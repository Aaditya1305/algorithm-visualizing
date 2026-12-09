/**
 * breusch-pagan-test.test.ts - Correctness against a direct computation, the
 * chi-square tail against numeric integration, frame shape, line coverage, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { breuschPagan, chiSquareUpperTail, fitLine } from "./breusch-pagan-test";
import type { VisualFrame } from "@/types";

/** Simpson integration of the one-degree chi-square pdf above x. */
function numericTail(x: number, df: number): number {
    expect(df).toBe(1);
    // For df = 1, f(t) = t^(-1/2) exp(-t/2) / sqrt(2 pi).
    const pdf = (t: number): number => Math.exp(-t / 2) / Math.sqrt(2 * Math.PI * t);
    const upper = x + 200;
    const steps = 20000;
    const h = (upper - x) / steps;
    let sum = pdf(x) + pdf(upper);
    for (let i = 1; i < steps; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * pdf(x + i * h);
    }
    return (sum * h) / 3;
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

describe("Breusch-Pagan Test", () => {
    it("matches an independent least-squares and LM computation", () => {
        const input = mod.defaultInput as { x: number[]; y: number[] };
        const { x, y } = input;
        const n = x.length;
        const xbar = x.reduce((a, b) => a + b, 0) / n;
        const ybar = y.reduce((a, b) => a + b, 0) / n;
        let sxx = 0;
        let sxy = 0;
        for (let i = 0; i < n; i += 1) {
            sxx += (x[i] - xbar) ** 2;
            sxy += (x[i] - xbar) * (y[i] - ybar);
        }
        const slope = sxy / sxx;
        const intercept = ybar - slope * xbar;

        const result = breuschPagan(x, y);
        expect(result.slope).toBeCloseTo(slope, 10);
        expect(result.intercept).toBeCloseTo(intercept, 10);
        expect(result.residuals.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 10);

        const e2 = result.residuals.map((e) => e * e);
        const gbar = e2.reduce((a, b) => a + b, 0) / n;
        let sgg = 0;
        let sxg = 0;
        for (let i = 0; i < n; i += 1) {
            sgg += (e2[i] - gbar) ** 2;
            sxg += (x[i] - xbar) * (e2[i] - gbar);
        }
        const r2 = (sxg * sxg) / (sxx * sgg);
        expect(result.auxiliaryR2).toBeCloseTo(r2, 12);
        expect(result.lm).toBeCloseTo(n * r2, 12);
        expect(fitLine(x, y).slope).toBeCloseTo(slope, 10);
    });

    it("computes the chi-square upper tail correctly", () => {
        for (const x of [0.5, 2, 5]) {
            expect(chiSquareUpperTail(x, 2)).toBeCloseTo(Math.exp(-x / 2), 9);
        }
        for (const x of [0.5, 2, 5]) {
            expect(chiSquareUpperTail(x, 1)).toBeCloseTo(numericTail(x, 1), 2);
        }
    });

    it("renders valid frames, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(JSON.stringify(frames)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
