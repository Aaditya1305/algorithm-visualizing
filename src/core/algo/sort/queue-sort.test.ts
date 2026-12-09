/**
 * queue-sort.test.ts – Property tests for Queue Sort.
 */

import { describe, expect, it } from "vitest";
import mod, { queueSortValues } from "./queue-sort";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const reference = (values: number[]): number[] => [...values].sort((a, b) => a - b);

describe("Queue Sort", () => {
    it("matches the reference sort on seeded random arrays", () => {
        const rng = mulberry32(11);
        for (let trial = 0; trial < 40; trial += 1) {
            const n = Math.floor(rng() * 9);
            const values = Array.from({ length: n }, () => Math.floor(rng() * 21) - 10);
            expect(queueSortValues(values)).toEqual(reference(values));
        }
    });

    it("preserves the multiset in every frame and ends sorted", () => {
        const input = [4, 1, 3, 2];
        const frames = [...mod.run(input)];
        const sortedInput = reference(input);
        for (const frame of frames) {
            const values = frame.entities.map((entity) => Number(entity.value));
            expect(reference(values)).toEqual(sortedInput);
        }
        const last = frames[frames.length - 1];
        expect(last?.entities.map((entity) => Number(entity.value))).toEqual(sortedInput);
    });

    it("emits well-formed frames with an in-range pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.stepNumber).toBeGreaterThanOrEqual(0);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });

    it("handles empty input without throwing", () => {
        const frames = [...mod.run([])];
        const last = frames[frames.length - 1];
        expect(last?.entities).toEqual([]);
    });
});
