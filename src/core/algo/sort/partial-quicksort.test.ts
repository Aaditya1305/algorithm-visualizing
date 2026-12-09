/**
 * partial-quicksort.test.ts – Property tests for Partial Quicksort.
 */

import { describe, expect, it } from "vitest";
import mod, { partialQuickSortValues } from "./partial-quicksort";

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

describe("Partial Quicksort", () => {
    it("orders exactly the first k entries of the full sort", () => {
        const rng = mulberry32(23);
        for (let trial = 0; trial < 50; trial += 1) {
            const n = Math.floor(rng() * 10);
            const values = Array.from({ length: n }, () => Math.floor(rng() * 15) - 5);
            const k = Math.floor(rng() * (n + 1));
            const result = partialQuickSortValues(values, k);
            const sorted = reference(values);
            expect(result.slice(0, k)).toEqual(sorted.slice(0, k));
            expect(reference(result)).toEqual(sorted);
            if (k > 0 && k < n) {
                expect(Math.max(...result.slice(0, k))).toBeLessThanOrEqual(
                    Math.min(...result.slice(k)),
                );
            }
        }
    });

    it("handles the k = 0 and k = n edge cases", () => {
        const values = [4, 1, 3, 2];
        expect(reference(partialQuickSortValues(values, 0))).toEqual(reference(values));
        expect(partialQuickSortValues(values, values.length)).toEqual(reference(values));
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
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
});
