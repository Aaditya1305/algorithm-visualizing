/**
 * conformal-prediction.test.ts - Independent least squares and quantile checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./conformal-prediction";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
    testX: number[];
    alpha: number;
    calibrationFraction: number;
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function reference(input: Input) {
    const n = Math.min(input.x.length, input.y.length);
    const xs = input.x.slice(0, n);
    const ys = input.y.slice(0, n);
    const calibrationCount = Math.min(n - 3, Math.max(2, Math.round(n * input.calibrationFraction)));
    const properCount = n - calibrationCount;
    const px = xs.slice(0, properCount);
    const py = ys.slice(0, properCount);
    const xbar = mean(px);
    const ybar = mean(py);
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < properCount; i += 1) {
        sxy += ((px[i] ?? 0) - xbar) * ((py[i] ?? 0) - ybar);
        sxx += ((px[i] ?? 0) - xbar) ** 2;
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = ybar - slope * xbar;
    const scores = xs.slice(properCount).map((xi, i) => Math.abs((ys[properCount + i] ?? 0) - (slope * xi + intercept)));
    const sorted = [...scores].sort((a, b) => a - b);
    const k = Math.min(calibrationCount, Math.max(1, Math.ceil((calibrationCount + 1) * (1 - input.alpha))));
    const q = sorted[k - 1] ?? 0;
    const predictions = input.testX.map((value) => slope * value + intercept);
    return { slope, intercept, k, q, predictions, lower: predictions.map((v) => v - q), upper: predictions.map((v) => v + q) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout === "point" || frame.layout === "array").toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Split conformal prediction", () => {
    const input = mod.defaultInput as Input;

    it("matches an independent fit and quantile", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["slope"] as number).toBeCloseTo(expected.slope, 10);
        expect(meta?.["intercept"] as number).toBeCloseTo(expected.intercept, 10);
        expect(meta?.["k"]).toBe(expected.k);
        expect(meta?.["q"] as number).toBeCloseTo(expected.q, 12);
        (meta?.["predictions"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.predictions[i] ?? 0, 10));
        (meta?.["lower"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.lower[i] ?? 0, 10));
        (meta?.["upper"] as number[]).forEach((value, i) => expect(value).toBeCloseTo(expected.upper[i] ?? 0, 10));
    });

    it("centers every interval on its prediction with a common width", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const predictions = meta?.["predictions"] as number[];
        const lower = meta?.["lower"] as number[];
        const upper = meta?.["upper"] as number[];
        const q = meta?.["q"] as number;
        predictions.forEach((value, i) => {
            expect(lower[i] as number).toBeLessThanOrEqual(value);
            expect(upper[i] as number).toBeGreaterThanOrEqual(value);
            expect(((upper[i] as number) - (lower[i] as number))).toBeCloseTo(2 * q, 10);
        });
    });

    it("reaches at least the nominal calibration coverage", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        expect(meta?.["coverage"] as number).toBeGreaterThanOrEqual(1 - input.alpha - 1e-12);
    });

    it("shrinks the band as alpha grows", () => {
        const tight = [...mod.run({ ...input, alpha: 0.1 })].at(-1)?.meta["q"] as number;
        const loose = [...mod.run({ ...input, alpha: 0.4 })].at(-1)?.meta["q"] as number;
        expect(tight).toBeGreaterThanOrEqual(loose);
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
