/**
 * mauchly-sphericity-test.test.ts - Explicit 3x3 cofactor determinant reference, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mauchly-sphericity-test";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
}

/** Determinant of a 3x3 matrix by the cofactor expansion. */
function det3(m: number[][]): number {
    const a = m[0]?.[0] ?? 0;
    const b = m[0]?.[1] ?? 0;
    const c = m[0]?.[2] ?? 0;
    const d = m[1]?.[0] ?? 0;
    const e = m[1]?.[1] ?? 0;
    const f = m[1]?.[2] ?? 0;
    const g = m[2]?.[0] ?? 0;
    const h = m[2]?.[1] ?? 0;
    const i = m[2]?.[2] ?? 0;
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

/** Independent covariance, determinant, and chi-square computation. */
function reference(input: Input): { W: number; chiSquare: number; df: number; determinant: number; trace: number } {
    const data = input.data;
    const n = data.length;
    const p = data[0]?.length ?? 1;
    const means = Array.from({ length: p }, (_unused, j) => data.reduce((sum, row) => sum + (row[j] ?? 0), 0) / n);
    const cov = Array.from({ length: p }, (_unused, i) =>
        Array.from({ length: p }, (_v, j) => {
            let sum = 0;
            for (const row of data) {
                sum += ((row[i] ?? 0) - (means[i] ?? 0)) * ((row[j] ?? 0) - (means[j] ?? 0));
            }
            return sum / (n - 1);
        }),
    );
    const determinant = det3(cov);
    const trace = cov.reduce((sum, row, idx) => sum + (row[idx] ?? 0), 0);
    const W = Math.min(1, Math.max(0, determinant / Math.pow(trace / p, p)));
    const factor = (2 * p * p + p + 2) / (6 * p);
    const chiSquare = -((n - 1) - factor) * Math.log(Math.max(W, Number.MIN_VALUE));
    return { W, chiSquare, df: (p * (p - 1)) / 2 - 1, determinant, trace };
}

function checkFrames(frames: VisualFrame[], p: number): void {
    expect(frames.length).toBe(9);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(p * p);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(p);
        expect(frame.meta["cols"]).toBe(p);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBe(index);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("MauchlySphericityTest", () => {
    it("matches an independent covariance and determinant computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.data[0]?.length ?? 1);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["determinant"])).toBeCloseTo(expected.determinant, 9);
        expect(Number(final?.["trace"])).toBeCloseTo(expected.trace, 9);
        expect(Number(final?.["W"])).toBeCloseTo(expected.W, 9);
        expect(Number(final?.["chiSquare"])).toBeCloseTo(expected.chiSquare, 9);
        expect(final?.["df"]).toBe(expected.df);
    });

    it("keeps W in the unit interval and chi-square nonnegative", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            const W = Number(frame.meta["W"]);
            expect(W).toBeGreaterThanOrEqual(0);
            expect(W).toBeLessThanOrEqual(1);
            expect(Number(frame.meta["chiSquare"])).toBeGreaterThanOrEqual(-1e-9);
        }
    });

    it("is deterministic for a fixed input", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(9);
        expect(generator.next().done).toBe(true);
    });
});
