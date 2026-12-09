/**
 * longest-common-increasing-subsequence.test.ts – Brute-force subsequence
 * enumeration, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./longest-common-increasing-subsequence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function isSubsequence(candidate: number[], source: number[]): boolean {
    let index = 0;
    for (const value of source) {
        if (index < candidate.length && candidate[index] === value) {
            index += 1;
        }
    }
    return index === candidate.length;
}

function isIncreasing(values: number[]): boolean {
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i] as number) <= (values[i - 1] as number)) {
            return false;
        }
    }
    return true;
}

/** Enumerate every subsequence of a and keep the longest valid common one. */
function brute(a: number[], b: number[]): number {
    let best = 0;
    const total = 1 << a.length;
    for (let mask = 0; mask < total; mask += 1) {
        const candidate: number[] = [];
        for (let i = 0; i < a.length; i += 1) {
            if (mask & (1 << i)) {
                candidate.push(a[i] as number);
            }
        }
        if (
            candidate.length > best &&
            isIncreasing(candidate) &&
            isSubsequence(candidate, b)
        ) {
            best = candidate.length;
        }
    }
    return best;
}

function finalLength(a: number[], b: number[]): number {
    const frames = collect({ a, b });
    return Number(frames[frames.length - 1]?.meta["lcis"]);
}

describe("LongestCommonIncreasingSubsequence", () => {
    it("matches exhaustive subsequence enumeration on small arrays", () => {
        const cases: Array<[number[], number[]]> = [
            [[], []],
            [[1], [1]],
            [[1, 2, 3], [3, 2, 1]],
            [[2, 3, 1, 4], [1, 3, 4, 2]],
            [[5, 1, 3, 2, 4], [3, 5, 2, 4, 1]],
            [[1, 2, 1, 2, 3], [2, 1, 3, 2, 1]],
        ];
        for (const [a, b] of cases) {
            expect(finalLength(a, b)).toBe(brute(a, b));
        }
    });

    it("emits well-formed grid frames", () => {
        for (const frame of collect(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        expect(frames[frames.length - 1]?.meta["lcis"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
