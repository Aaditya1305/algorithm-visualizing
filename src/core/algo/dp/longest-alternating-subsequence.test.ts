/**
 * longest-alternating-subsequence.test.ts – Exhaustive subsequence
 * cross-check, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./longest-alternating-subsequence";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** A subsequence alternates when every consecutive difference is nonzero and flips sign. */
function brute(values: number[]): number {
    const n = values.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const seq: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if (mask & (1 << i)) {
                seq.push(values[i] as number);
            }
        }
        if (seq.length <= 1) {
            best = Math.max(best, seq.length);
            continue;
        }
        let ok = true;
        let previousSign = 0;
        for (let t = 1; t < seq.length; t += 1) {
            const diff = (seq[t] as number) - (seq[t - 1] as number);
            if (diff === 0) {
                ok = false;
                break;
            }
            const sign = Math.sign(diff);
            if (previousSign !== 0 && sign === previousSign) {
                ok = false;
                break;
            }
            previousSign = sign;
        }
        if (ok) {
            best = Math.max(best, seq.length);
        }
    }
    return best;
}

function finalAnswer(values: number[]): number {
    const frames = collect({ values });
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("LongestAlternatingSubsequence", () => {
    it("matches exhaustive subsequence enumeration", () => {
        const cases: number[][] = [
            [],
            [1],
            [1, 1, 1],
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            [1, 7, 4, 9, 2, 5],
            [3, 1, 4, 1, 5, 9, 2, 6],
            [2, 2, 1, 1, 3, 3, 0],
        ];
        for (const values of cases) {
            expect(finalAnswer(values)).toBe(brute(values));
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
