/**
 * palindromic-subsequence-count.test.ts – Exhaustive subset cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./palindromic-subsequence-count";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Count palindromic subsequences by trying every non-empty position subset. */
function brute(s: string): number {
    let count = 0;
    for (let mask = 1; mask < 1 << s.length; mask += 1) {
        const chars: string[] = [];
        for (let i = 0; i < s.length; i += 1) {
            if (mask & (1 << i)) {
                chars.push(s[i] as string);
            }
        }
        const text = chars.join("");
        if (text === [...text].reverse().join("")) {
            count += 1;
        }
    }
    return count;
}

function finalCount(s: string): number {
    const frames = collect({ s });
    const last = frames[frames.length - 1]!;
    return Number(last.meta["count"]);
}

describe("PalindromicSubsequenceCount", () => {
    it("matches exhaustive subset enumeration", () => {
        for (const s of ["", "a", "aa", "ab", "aba", "abaab", "abcba", "aaaa", "abcabc", "abca"]) {
            expect(finalCount(s)).toBe(brute(s));
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
