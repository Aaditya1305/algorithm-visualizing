/** clock-pro-page-replacement.test.ts - Resident invariants, ghost bounds, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod, { replayClockPro } from "./clock-pro-page-replacement";
import type { VisualFrame } from "@/types";

function makeStream(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
}

function checkFrames(frames: VisualFrame[], capacity: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength((capacity + 1) * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["capacity"]).toBe(capacity);
    });
}

describe("CLOCK-Pro", () => {
    it("keeps the requested page resident and bounds the test list", () => {
        const next = makeStream(2024);
        for (let trial = 0; trial < 40; trial += 1) {
            const capacity = 1 + (trial % 5);
            const accesses = Array.from({ length: 30 }, () => next() % 9);
            const steps = replayClockPro(capacity, accesses);
            expect(steps).toEqual(replayClockPro(capacity, accesses));
            expect(steps).toHaveLength(accesses.length);

            let previous: Array<number | null> = new Array<number | null>(capacity).fill(null);
            let hits = 0;
            let misses = 0;
            for (const step of steps) {
                const wasResident = previous.includes(step.page);
                expect(step.hit).toBe(wasResident);
                if (step.hit) hits += 1;
                else misses += 1;
                expect(step.hits).toBe(hits);
                expect(step.misses).toBe(misses);
                expect(step.resident).toContain(step.page);

                const resident = step.resident.filter((page): page is number => page !== null);
                expect(new Set(resident).size).toBe(resident.length);
                expect(step.test).toHaveLength(new Set(step.test).size);
                expect(step.test.length).toBeLessThanOrEqual(capacity);
                for (const ghost of step.test) expect(resident).not.toContain(ghost);
                for (const move of step.handMoves) {
                    expect(["clear", "demote", "evict", "free"]).toContain(move.action);
                }
                previous = step.resident;
            }
        }
    });

    it("exercises hits, promotions, ghost hits, and evictions on the default trace", () => {
        const steps = replayClockPro(3, [0, 1, 2, 0, 3, 1, 4, 2, 0, 5]);
        expect(steps.some((step) => step.hit)).toBe(true);
        expect(steps.some((step) => step.promoted)).toBe(true);
        expect(steps.some((step) => step.ghostHit)).toBe(true);
        expect(steps.some((step) => step.evicted !== null)).toBe(true);
        const last = steps[steps.length - 1];
        expect((last?.hits ?? 0) + (last?.misses ?? 0)).toBe(10);
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        const oracle = replayClockPro(3, [0, 1, 2, 0, 3, 1, 4, 2, 0, 5]);
        expect(final?.["hits"]).toBe(oracle[oracle.length - 1]?.hits);
        expect(final?.["misses"]).toBe(oracle[oracle.length - 1]?.misses);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
