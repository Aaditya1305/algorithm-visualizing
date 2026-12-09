/** set-transformer.test.ts - Softmax rows, permutation invariance, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { softmax } from "./set-transformer";
import type { VisualFrame } from "@/types";

interface Input {
    tokens: number[][];
}

function pooled(frames: VisualFrame[]): number[] {
    return (frames[frames.length - 1]?.meta["pooled"] as number[]) ?? [];
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThanOrEqual(n * n);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Set Transformer Attention", () => {
    it("normalizes every softmax row", () => {
        for (const row of [
            [1, 2, 3],
            [0, 0, 0],
            [-5, 10, 0.5],
        ]) {
            const weights = softmax(row);
            expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
            expect(weights.every((value) => value >= 0 && value <= 1)).toBe(true);
        }
    });

    it("produces a pooled summary that is invariant to input order", () => {
        const input = mod.defaultInput as Input;
        const base = pooled([...mod.run(input)]);
        const reversed = pooled([...mod.run({ tokens: [...input.tokens].reverse() })]);
        const rotated = pooled([...mod.run({ tokens: [...input.tokens.slice(2), ...input.tokens.slice(0, 2)] })]);
        base.forEach((value, index) => {
            expect(reversed[index]).toBeCloseTo(value, 10);
            expect(rotated[index]).toBeCloseTo(value, 10);
        });
    });

    it("matches a brute-force pooled attention computation", () => {
        const input = mod.defaultInput as Input;
        const identity = [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
        ];
        const n = input.tokens.length;
        const d = input.tokens[0]?.length ?? 1;
        const scores = input.tokens.map((a) =>
            input.tokens.map((b) => a.reduce((sum, value, k) => sum + value * (b[k] ?? 0), 0) / Math.sqrt(d)),
        );
        const weights = scores.map((row) => softmax(row));
        const z = weights.map((row) =>
            Array.from({ length: d }, (_unused, dim) =>
                row.reduce((sum, a, j) => sum + a * (input.tokens[j]?.[dim] ?? 0), 0),
            ),
        );
        const expected = Array.from({ length: d }, (_unused, dim) =>
            z.reduce((sum, vector) => sum + (vector[dim] ?? 0), 0) / n,
        );
        const got = pooled([...mod.run({ tokens: input.tokens, wq: identity, wk: identity, wv: identity })]);
        expected.forEach((value, index) => expect(got[index]).toBeCloseTo(value, 10));
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, (mod.defaultInput as Input).tokens.length);
        expect(mod.run(mod.defaultInput).next().done).toBe(false);
    });
});
