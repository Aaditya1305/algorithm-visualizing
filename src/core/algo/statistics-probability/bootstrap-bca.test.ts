/**
 * bootstrap-bca.test.ts - Independent BCa reconstruction and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./bootstrap-bca";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[];
    resamples: number;
    confidence: number;
    seed: number;
}

/** Independent copy of the seeded mulberry32 generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function mean(values: number[]): number {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function quantileRef(values: number[], p: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const pos = Math.min(1, Math.max(0, p)) * (sorted.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    const frac = pos - lo;
    return (sorted[lo] ?? 0) * (1 - frac) + (sorted[hi] ?? 0) * frac;
}

function normalPdf(x: number): number {
    return Math.exp((-x * x) / 2) / Math.sqrt(2 * Math.PI);
}

/** Normal CDF by Simpson quadrature, independent from the module's erf. */
function normalCdfRef(x: number): number {
    const lo = -10;
    if (x <= lo) return 0;
    const panels = 2000;
    const h = (x - lo) / panels;
    let sum = normalPdf(lo) + normalPdf(x);
    for (let i = 1; i < panels; i += 1) sum += (i % 2 === 0 ? 2 : 4) * normalPdf(lo + i * h);
    return Math.min(1, Math.max(0, (h / 3) * sum));
}

function inverseNormalRef(p: number): number {
    let lo = -10;
    let hi = 10;
    for (let i = 0; i < 80; i += 1) {
        const mid = (lo + hi) / 2;
        if (normalCdfRef(mid) < p) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

function reference(input: Input) {
    const n = input.data.length;
    const rng = makeRng(input.seed);
    const theta = mean(input.data);
    const jackknife = input.data.map((_unused, i) => mean(input.data.filter((_v, j) => j !== i)));
    const jackMean = mean(jackknife);
    let cube = 0;
    let square = 0;
    for (const value of jackknife) {
        const diff = jackMean - value;
        cube += diff ** 3;
        square += diff ** 2;
    }
    const acceleration = square === 0 ? 0 : cube / (6 * square ** 1.5);
    const boots: number[] = [];
    for (let b = 0; b < input.resamples; b += 1) {
        let sum = 0;
        for (let j = 0; j < n; j += 1) sum += input.data[Math.floor(rng() * n)] ?? 0;
        boots.push(sum / n);
    }
    const below = boots.filter((value) => value < theta).length;
    const fraction = Math.min(1 - 0.5 / input.resamples, Math.max(0.5 / input.resamples, below / input.resamples));
    const z0 = inverseNormalRef(fraction);
    const alpha = 1 - input.confidence;
    const adjust = (p: number): number => {
        const z = inverseNormalRef(p);
        const shifted = z0 + z;
        const mapped = normalCdfRef(z0 + shifted / (1 - acceleration * shifted));
        return Math.min(1 - 1e-9, Math.max(1e-9, mapped));
    };
    const adjustedLow = adjust(alpha / 2);
    const adjustedHigh = adjust(1 - alpha / 2);
    return {
        theta,
        acceleration,
        boots,
        below,
        z0,
        adjustedLow,
        adjustedHigh,
        ciLow: quantileRef(boots, adjustedLow),
        ciHigh: quantileRef(boots, adjustedHigh),
    };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout === "array" || frame.layout === "point").toBe(true);
        expect(frame.entities.every((entity) => entity.id.length > 0)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("BCa bootstrap", () => {
    const input = mod.defaultInput as Input;

    it("reproduces the bootstrap sample and the BCa adjustment independently", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;

        expect(meta?.["theta"]).toBeCloseTo(expected.theta, 12);
        expect(meta?.["acceleration"] as number).toBeCloseTo(expected.acceleration, 10);
        expect(meta?.["z0"] as number).toBeCloseTo(expected.z0, 6);
        expect(meta?.["adjustedLow"] as number).toBeCloseTo(expected.adjustedLow, 5);
        expect(meta?.["adjustedHigh"] as number).toBeCloseTo(expected.adjustedHigh, 5);
        expect(meta?.["ciLow"] as number).toBeCloseTo(expected.ciLow, 4);
        expect(meta?.["ciHigh"] as number).toBeCloseTo(expected.ciHigh, 4);

        const boots = meta?.["boots"] as number[];
        expect(boots.length).toBe(input.resamples);
        boots.forEach((value, i) => expect(value).toBeCloseTo(expected.boots[i] ?? 0, 12));
    });

    it("keeps the interval ordered inside the bootstrap range", () => {
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        const boots = meta?.["boots"] as number[];
        const low = meta?.["ciLow"] as number;
        const high = meta?.["ciHigh"] as number;
        expect(low).toBeLessThanOrEqual(high);
        expect(low).toBeGreaterThanOrEqual(Math.min(...boots) - 1e-12);
        expect(high).toBeLessThanOrEqual(Math.max(...boots) + 1e-12);
    });

    it("is deterministic for the same seed", () => {
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        const a = first[first.length - 1]?.meta;
        const b = second[second.length - 1]?.meta;
        expect(a?.["ciLow"]).toBe(b?.["ciLow"]);
        expect(a?.["ciHigh"]).toBe(b?.["ciHigh"]);
        expect(a?.["boots"]).toEqual(b?.["boots"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
