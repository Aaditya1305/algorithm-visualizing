/**
 * thanos-sort.test.ts – Property tests for Thanos Sort.
 *
 * The output must be sorted, must be a subsequence of the input, and must be
 * reproducible because the module uses a seeded PRNG.
 */

import { describe, expect, it } from "vitest";
import thanosSort from "./thanos-sort";

function drain(input: unknown) {
    return [...thanosSort.run(input)];
}

function finalValues(frames: ReturnType<typeof drain>): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function isSubsequence(part: number[], whole: number[]): boolean {
    let cursor = 0;
    for (const value of whole) {
        if (cursor < part.length && part[cursor] === value) {
            cursor += 1;
        }
    }
    return cursor === part.length;
}

describe("ThanosSort", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(thanosSort.defaultInput);
        const pseudo = thanosSort.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("array");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(1000);
    });

    it("is deterministic despite the randomness", () => {
        const first = drain(thanosSort.defaultInput);
        const second = drain(thanosSort.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("returns a sorted subsequence of the input", () => {
        const cases = [
            [42, 7, 19, 3, 88, 15, 60, 1],
            [5, 4, 3, 2, 1],
            [1, 2, 3, 4, 5],
            [9, 9, 9, 9],
            [0, 100, 50, 25, 75],
            [],
            [7],
        ];

        for (const input of cases) {
            const output = finalValues(drain(input));
            expect(output).toEqual([...output].sort((a, b) => a - b));
            expect(isSubsequence(output, input)).toBe(true);
            expect(output.length).toBeLessThanOrEqual(input.length);
        }
    });
});
