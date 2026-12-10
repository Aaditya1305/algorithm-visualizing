/**
 * bayesian-optimization.test.ts - Independent GP posterior, acquisition, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./bayesian-optimization";
import type { VisualFrame } from "@/types";

interface Input {
    initialX: number[];
    iterations: number;
    lengthScale: number;
    noise: number;
}

interface Observation {
    x: number;
    y: number;
}

/** Standard normal density. */
function pdf(z: number): number {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** Standard normal CDF by Simpson integration, independent of the module. */
function cdf(z: number): number {
    const lo = -10;
    const hi = z;
    const n = 2000;
    const h = (hi - lo) / n;
    let sum = pdf(lo) + pdf(hi);
    for (let i = 1; i < n; i += 1) {
        sum += (i % 2 === 0 ? 2 : 4) * pdf(lo + i * h);
    }
    return Math.min(1, Math.max(0, (sum * h) / 3));
}

function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const a = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = swap;
        const diag = a[col]?.[col] ?? 1;
        for (let j = 0; j < 2 * n; j += 1) {
            const row = a[col] as number[];
            row[j] = (row[j] ?? 0) / diag;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = 0; j < 2 * n; j += 1) {
                const target = a[row] as number[];
                target[j] = (target[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row.slice(n));
}

function multiply(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => row.reduce((acc, value, j) => acc + value * (vector[j] ?? 0), 0));
}

function dot(a: number[], b: number[]): number {
    return a.reduce((acc, value, i) => acc + value * (b[i] ?? 0), 0);
}

/** Independent recomputation of the expected-improvement argmax. */
function referenceCandidate(observations: Observation[], grid: number[], lengthScale: number, noise: number): number {
    const xs = observations.map((obs) => obs.x);
    const ys = observations.map((obs) => obs.y);
    const n = xs.length;
    const kernel: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < n; j += 1) {
            const d = (xs[i] ?? 0) - (xs[j] ?? 0);
            row.push(Math.exp(-(d * d) / (2 * lengthScale * lengthScale)));
        }
        row[i] = (row[i] ?? 0) + noise;
        kernel.push(row);
    }
    const inverse = invert(kernel);
    const alpha = multiply(inverse, ys);
    const best = Math.min(...ys);
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let index = 0; index < grid.length; index += 1) {
        const t = grid[index] ?? 0;
        const kt = xs.map((x) => {
            const d = t - x;
            return Math.exp(-(d * d) / (2 * lengthScale * lengthScale));
        });
        const mean = dot(kt, alpha);
        const variance = Math.max(0, 1 - dot(kt, multiply(inverse, kt)));
        const sd = Math.sqrt(variance);
        const improvement = best - mean;
        const score = sd === 0 ? Math.max(0, improvement) : improvement * cdf(improvement / sd) + sd * pdf(improvement / sd);
        if (score > bestScore + 1e-12) {
            bestScore = score;
            bestIndex = index;
        }
    }
    return grid[bestIndex] ?? 0;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Bayesian Optimization", () => {
    it("selects the expected-improvement maximizer on every acquisition frame", () => {
        const input = mod.defaultInput as Input;
        const grid: number[] = [];
        for (let x = 0; x <= 6 + 1e-9; x += 0.5) {
            grid.push(Number(x.toFixed(4)));
        }
        const frames = [...mod.run(input)];
        checkFrames(frames);
        let checked = 0;
        for (const frame of frames) {
            const candidate = frame.entities.find((entity) => entity.id === "candidate");
            if (!candidate) {
                continue;
            }
            const observations = frame.entities
                .filter((entity) => entity.id.startsWith("obs-"))
                .map((entity) => ({ x: entity.x, y: Number(entity.value) }));
            expect(candidate.x).toBeCloseTo(referenceCandidate(observations, grid, input.lengthScale, input.noise), 9);
            checked += 1;
        }
        expect(checked).toBe(input.iterations);
    });

    it("converges toward the quadratic optimum", () => {
        const frames = [...mod.run({ initialX: [0.5, 5.5], iterations: 12, lengthScale: 1, noise: 1e-6 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Math.abs(Number(final?.["bestX"]) - 3)).toBeLessThanOrEqual(1);
        expect(Number(final?.["bestY"])).toBeLessThan(0.5);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
