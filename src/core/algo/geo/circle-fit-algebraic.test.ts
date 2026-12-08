/**
 * circle-fit-algebraic.test.ts – Exact-circle recovery, degenerate and tiny
 * inputs, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./circle-fit-algebraic";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function finalMeta(points: Pt[]) {
    const frames = collect({ points });
    return frames[frames.length - 1]!.meta;
}

/** Points exactly on a circle, an independent construction. */
function onCircle(center: Pt, radius: number, count: number): Pt[] {
    return Array.from({ length: count }, (_, k) => {
        const angle = (2 * Math.PI * k) / count;
        return [
            center[0] + radius * Math.cos(angle),
            center[1] + radius * Math.sin(angle),
        ] as Pt;
    });
}

describe("CircleFitAlgebraic", () => {
    it("recovers an exact circle", () => {
        for (const [center, radius] of [
            [[3, -2], 5],
            [[0, 0], 1],
            [[-4, 6], 2.5],
        ] as Array<[Pt, number]>) {
            const meta = finalMeta(onCircle(center, radius, 8));
            expect(Number(meta["x"])).toBeCloseTo(center[0], 5);
            expect(Number(meta["y"])).toBeCloseTo(center[1], 5);
            expect(Number(meta["radius"])).toBeCloseTo(radius, 5);
            expect(meta["degenerate"]).toBe(false);
        }
    });

    it("falls back gracefully on degenerate and tiny inputs", () => {
        const collinear = finalMeta([[0, 0], [1, 0], [2, 0]]);
        expect(collinear["degenerate"]).toBe(true);
        expect(Number.isFinite(Number(collinear["x"]))).toBe(true);
        expect(Number.isFinite(Number(collinear["radius"]))).toBe(true);

        for (const points of [[], [[1, 2]], [[0, 0], [3, 4]]] as Pt[][]) {
            const meta = finalMeta(points);
            expect(Number.isFinite(Number(meta["x"]))).toBe(true);
            expect(Number.isFinite(Number(meta["y"]))).toBe(true);
            expect(Number.isFinite(Number(meta["radius"]))).toBe(true);
        }
    });

    it("emits well-formed point frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["radius"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
