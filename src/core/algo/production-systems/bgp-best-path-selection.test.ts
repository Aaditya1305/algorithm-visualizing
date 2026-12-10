/** bgp-best-path-selection.test.ts - Independent stage oracle, survivor nesting, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { applyCriterion, type BgpRoute } from "./bgp-best-path-selection";
import type { VisualFrame } from "@/types";

function makeStream(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
}

/** Independent restatement of the seven stages, built from plain filters. */
function oracleSurvivors(routes: BgpRoute[]): number[][] {
    const snapshot: number[][] = [];
    let current = [...routes];
    const record = (): void => {
        snapshot.push(current.map((route) => route.id).sort((a, b) => a - b));
    };
    record();
    const best = (values: number[], high: boolean): number =>
        high ? Math.max(...values) : Math.min(...values);

    current = current.filter(
        (route) =>
            route.localPref ===
            best(
                current.map((r) => r.localPref),
                true,
            ),
    );
    record();
    current = current.filter(
        (route) =>
            route.asPath ===
            best(
                current.map((r) => r.asPath),
                false,
            ),
    );
    record();
    current = current.filter(
        (route) =>
            route.origin ===
            best(
                current.map((r) => r.origin),
                false,
            ),
    );
    record();
    const medFloor = new Map<number, number>();
    for (const route of current)
        medFloor.set(
            route.neighborAs,
            Math.min(medFloor.get(route.neighborAs) ?? Infinity, route.med),
        );
    current = current.filter((route) => route.med === medFloor.get(route.neighborAs));
    record();
    if (current.some((route) => route.ebgp)) current = current.filter((route) => route.ebgp);
    record();
    current = current.filter(
        (route) =>
            route.igpMetric ===
            best(
                current.map((r) => r.igpMetric),
                false,
            ),
    );
    record();
    current = current.filter(
        (route) =>
            route.routerId ===
            best(
                current.map((r) => r.routerId),
                false,
            ),
    );
    record();
    return snapshot;
}

function checkFrames(frames: VisualFrame[], routes: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(routes * 8);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BGP best path selection", () => {
    it("matches an independent stage-by-stage oracle on many route sets", () => {
        const next = makeStream(31337);
        for (let trial = 0; trial < 60; trial += 1) {
            const count = 2 + (next() % 8);
            const routes: BgpRoute[] = Array.from({ length: count }, (_, id) => ({
                id,
                localPref: 100 + (next() % 3) * 50,
                asPath: next() % 5,
                origin: next() % 3,
                med: next() % 4,
                neighborAs: 65000 + (next() % 3),
                ebgp: next() % 2 === 0,
                igpMetric: next() % 5,
                routerId: next() % 6,
            }));
            const expected = oracleSurvivors(routes);
            const frames = [...mod.run({ routes })];
            const stageFrames = frames.filter((frame) => typeof frame.meta["stage"] === "number");
            expect(stageFrames).toHaveLength(7);
            stageFrames.forEach((frame, stage) => {
                expect(frame.meta["survivors"]).toEqual(expected[stage + 1]);
                const survivors = frame.meta["survivors"] as number[];
                expect(survivors.length).toBeGreaterThan(0);
                if (stage > 0) {
                    for (const id of survivors) expect(expected[stage] ?? []).toContain(id);
                }
            });
            const final = frames[frames.length - 1]?.meta;
            expect(expected[7]).toContain(final?.["winner"] as number);
        }
    });

    it("eliminates a route only when a survivor is strictly better on that criterion", () => {
        const next = makeStream(5150);
        for (let trial = 0; trial < 30; trial += 1) {
            const count = 3 + (next() % 6);
            const routes: BgpRoute[] = Array.from({ length: count }, (_, id) => ({
                id,
                localPref: 100 + (next() % 3) * 10,
                asPath: next() % 4,
                origin: next() % 3,
                med: next() % 4,
                neighborAs: 65000 + (next() % 2),
                ebgp: next() % 2 === 0,
                igpMetric: next() % 4,
                routerId: next() % 5,
            }));
            let current = routes;
            for (let stage = 0; stage < 7; stage += 1) {
                const before = current;
                current = applyCriterion(before, stage);
                const alive = new Set(current.map((route) => route.id));
                for (const removed of before.filter((route) => !alive.has(route.id))) {
                    const justified = current.some((survivor) => {
                        if (stage === 0) return survivor.localPref > removed.localPref;
                        if (stage === 1) return survivor.asPath < removed.asPath;
                        if (stage === 2) return survivor.origin < removed.origin;
                        if (stage === 3)
                            return (
                                survivor.neighborAs === removed.neighborAs &&
                                survivor.med < removed.med
                            );
                        if (stage === 4) return survivor.ebgp && !removed.ebgp;
                        if (stage === 5) return survivor.igpMetric < removed.igpMetric;
                        return survivor.routerId < removed.routerId;
                    });
                    expect(justified).toBe(true);
                }
            }
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 8);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["winner"]).toBe(7);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
