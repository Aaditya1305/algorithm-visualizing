/** Known values, monotonicity, symmetry, dyadic output, frames, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./minkowski-question-mark";
import type { VisualFrame } from "@/types";

function valueOf(p: number, q: number): number {
    const last = [...mod.run({ numerator: p, denominator: q })].at(-1)!;
    const num = Number(last.meta["valueNum"]);
    const den = Number(last.meta["valueDen"]);
    return num / den;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MinkowskiQuestionMark", () => {
    it("matches known values", () => {
        const known: Array<[number, number, number]> = [
            [0, 1, 0],
            [1, 1, 1],
            [1, 2, 1 / 2],
            [1, 3, 1 / 4],
            [2, 3, 3 / 4],
            [1, 4, 1 / 8],
            [3, 4, 7 / 8],
            [2, 5, 3 / 8],
            [3, 8, 5 / 16],
        ];
        for (const [p, q, expected] of known) {
            const frames = [...mod.run({ numerator: p, denominator: q })];
            checkFrames(frames);
            expect(valueOf(p, q)).toBeCloseTo(expected, 12);
        }
    });

    it("is strictly increasing over reduced fractions", () => {
        const fractions: Array<[number, number]> = [];
        for (let q = 1; q <= 7; q += 1) {
            for (let p = 0; p <= q; p += 1) {
                let a = p;
                let b = q;
                while (b > 0) [a, b] = [b, a % b];
                if (a === 1) fractions.push([p, q]);
            }
        }
        fractions.sort((x, y) => x[0] / x[1] - y[0] / y[1]);
        let previous = -Infinity;
        for (const [p, q] of fractions) {
            const value = valueOf(p, q);
            expect(value).toBeGreaterThan(previous);
            previous = value;
        }
    });

    it("is symmetric: ?(1 - x) = 1 - ?(x)", () => {
        for (const [p, q] of [[1, 3], [2, 5], [3, 8], [1, 7], [4, 9]] as Array<[number, number]>) {
            expect(valueOf(q - p, q)).toBeCloseTo(1 - valueOf(p, q), 12);
        }
    });

    it("always produces a dyadic denominator", () => {
        for (const [p, q] of [[3, 8], [5, 7], [2, 9], [11, 13]] as Array<[number, number]>) {
            const den = Number([...mod.run({ numerator: p, denominator: q })].at(-1)!.meta["valueDen"]);
            expect(den & (den - 1)).toBe(0);
        }
    });

    it("rejects an out-of-range fraction with a single frame", () => {
        const frames = [...mod.run({ numerator: 3, denominator: 2 })];
        expect(frames.length).toBe(1);
        expect(frames[0]!.meta["value"]).toBeNull();
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        [...generator];
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ numerator: 5, denominator: 7 })].map((f) => f.description);
        const b = [...mod.run({ numerator: 5, denominator: 7 })].map((f) => f.description);
        expect(a).toEqual(b);
    });
});
