/**
 * ljung-box-test.test.ts - Correctness against a direct computation, the
 * chi-square tail against closed forms, frame shape, line coverage, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { autocorrelation, chiSquareUpperTail } from "./ljung-box-test";
import type { VisualFrame } from "@/types";

function referenceQ(series: number[], lags: number): number {
    const n = series.length;
    const mean = series.reduce((a, b) => a + b, 0) / n;
    const centered = series.map((v) => v - mean);
    const denom = centered.reduce((a, v) => a + v * v, 0);
    let q = 0;
    for (let k = 1; k <= lags; k += 1) {
        let num = 0;
        for (let t = k; t < n; t += 1) num += centered[t] * centered[t - k];
        const rho = denom > 0 ? num / denom : 0;
        q += (n * (n + 2) * rho * rho) / (n - k);
    }
    return q;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const lineCount = mod.pseudocode?.length ?? 0;
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lineCount);
        usedLines.add(frame.codeLineNumber as number);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Ljung-Box Test", () => {
    it("matches a direct computation of Q and rho", () => {
        const input = mod.defaultInput as { series: number[]; lags: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["q"])).toBeCloseTo(referenceQ(input.series, input.lags), 8);
        expect(Number(final?.["df"])).toBe(input.lags);

        const n = input.series.length;
        const mean = input.series.reduce((a, b) => a + b, 0) / n;
        const centered = input.series.map((v) => v - mean);
        for (let k = 1; k <= input.lags; k += 1) {
            let num = 0;
            for (let t = k; t < n; t += 1) num += centered[t] * centered[t - k];
            const denom = centered.reduce((a, v) => a + v * v, 0);
            expect(autocorrelation(centered, k)).toBeCloseTo(num / denom, 12);
        }
    });

    it("computes the chi-square upper tail correctly", () => {
        for (const x of [0.5, 1, 2, 5, 10]) {
            expect(chiSquareUpperTail(x, 2)).toBeCloseTo(Math.exp(-x / 2), 10);
        }
        expect(chiSquareUpperTail(0, 5)).toBe(1);
        let previous = 2;
        for (const x of [0.1, 0.5, 1, 2, 4, 8]) {
            const tail = chiSquareUpperTail(x, 3);
            expect(tail).toBeGreaterThanOrEqual(0);
            expect(tail).toBeLessThanOrEqual(1);
            expect(tail).toBeLessThan(previous);
            previous = tail;
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
