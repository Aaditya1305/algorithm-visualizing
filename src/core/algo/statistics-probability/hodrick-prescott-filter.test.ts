/**
 * hodrick-prescott-filter.test.ts - Normal equations, lambda limits, optimality
 * against perturbations, zero-mean cycle, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hodrick-prescott-filter";
import type { VisualFrame } from "@/types";

interface Input {
    series: number[];
    lambda: number;
}

function penalty(t: number): number[][] {
    const k = Array.from({ length: Math.max(0, t - 2) }, () => new Array<number>(t).fill(0));
    for (let i = 0; i < k.length; i += 1) {
        k[i]![i] = 1;
        k[i]![i + 1] = -2;
        k[i]![i + 2] = 1;
    }
    const out = Array.from({ length: t }, () => new Array<number>(t).fill(0));
    for (let i = 0; i < k.length; i += 1) {
        for (let a = 0; a < t; a += 1) {
            for (let b = 0; b < t; b += 1) out[a]![b] = (out[a]![b] ?? 0) + k[i]![a]! * k[i]![b]!;
        }
    }
    return out;
}

function objective(tau: number[], series: number[], lambda: number): number {
    let value = 0;
    for (let i = 0; i < series.length; i += 1) value += (series[i]! - tau[i]!) ** 2;
    for (let i = 0; i + 2 < tau.length; i += 1) {
        const second = tau[i + 2]! - 2 * tau[i + 1]! + tau[i]!;
        value += lambda * second * second;
    }
    return value;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalVectors(frames: VisualFrame[]): { trend: number[]; cycle: number[] } {
    const meta = frames[frames.length - 1]?.meta;
    return { trend: meta?.["trend"] as number[], cycle: meta?.["cycle"] as number[] };
}

function checkFrames(frames: VisualFrame[], t: number): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThanOrEqual(t);
    });
}

describe("HodrickPrescottFilter", () => {
    it("satisfies the normal equations", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames, input.series.length);
        const { trend } = finalVectors(frames);
        const ktk = penalty(input.series.length);
        let maxResidual = 0;
        for (let a = 0; a < trend.length; a += 1) {
            let value = trend[a]! - input.series[a]!;
            for (let b = 0; b < trend.length; b += 1) value += input.lambda * ktk[a]![b]! * trend[b]!;
            maxResidual = Math.max(maxResidual, Math.abs(value));
        }
        expect(maxResidual).toBeLessThan(1e-8);
    });

    it("is optimal against deterministic perturbations", () => {
        const input = mod.defaultInput as Input;
        const { trend } = finalVectors(framesOf(input));
        const base = objective(trend, input.series, input.lambda);
        const directions = [
            trend.map((_v, i) => Math.sin(i + 1)),
            trend.map((_v, i) => Math.cos(i)),
            trend.map((_v, i) => (i % 2 === 0 ? 1 : -1)),
        ];
        for (const direction of directions) {
            const moved = trend.map((v, i) => v + 1e-3 * direction[i]!);
            expect(objective(moved, input.series, input.lambda)).toBeGreaterThanOrEqual(base - 1e-9);
        }
    });

    it("reduces to the data at lambda zero and flattens a constant series", () => {
        const series = (mod.defaultInput as Input).series;
        const zero = finalVectors(framesOf({ series, lambda: 0 }));
        zero.trend.forEach((value, i) => expect(value).toBeCloseTo(series[i]!, 12));

        const constant = [2, 2, 2, 2, 2];
        const flat = finalVectors(framesOf({ series: constant, lambda: 50 }));
        flat.trend.forEach((value) => expect(value).toBeCloseTo(2, 10));
        flat.cycle.forEach((value) => expect(value).toBeCloseTo(0, 10));
    });

    it("produces a zero-mean cycle", () => {
        const { cycle } = finalVectors(framesOf(mod.defaultInput));
        expect(cycle.reduce((sum, value) => sum + value, 0)).toBeCloseTo(0, 8);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
