/**
 * one-class-svm.test.ts - Brute-force dual optimum, KKT conditions, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./one-class-svm";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    nu: number;
    iterations: number;
    learningRate: number;
}

function kernelMatrix(points: Point[]): number[][] {
    return points.map((a) => points.map((b) => a[0] * b[0] + a[1] * b[1]));
}

function dual(kernel: number[][], alpha: number[]): number {
    let total = 0;
    for (let i = 0; i < alpha.length; i += 1) {
        for (let j = 0; j < alpha.length; j += 1) {
            total += (alpha[i] ?? 0) * (alpha[j] ?? 0) * (kernel[i]?.[j] ?? 0);
        }
    }
    return -0.5 * total;
}

/** Coarse exhaustive search over the feasible simplex for a small point set. */
function bruteForceDual(points: Point[], upper: number, step: number): number {
    const kernel = kernelMatrix(points);
    const n = points.length;
    let best = -Infinity;
    const alpha = new Array<number>(n).fill(0);
    const walk = (index: number, remaining: number): void => {
        if (index === n - 1) {
            const last = remaining;
            if (last < -1e-9 || last > upper + 1e-9) {
                return;
            }
            alpha[index] = Math.max(0, Math.min(upper, last));
            best = Math.max(best, dual(kernel, alpha));
            return;
        }
        for (let value = 0; value <= remaining + 1e-9 && value <= upper + 1e-9; value += step) {
            alpha[index] = value;
            walk(index + 1, remaining - value);
        }
    };
    walk(0, 1);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.some((entity) => entity.id === "w-vector")).toBe(true);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("One-Class SVM", () => {
    it("reaches at least the brute-force dual value on a small problem", () => {
        const points: Point[] = [
            [0, 0],
            [1, 0],
            [0, 1],
            [3, 3],
        ];
        const nu = 0.25;
        const upper = 1 / (nu * points.length);
        const frames = [...mod.run({ points, nu, iterations: 400, learningRate: 1 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const alpha = final?.["alpha"] as number[];
        const achieved = dual(kernelMatrix(points), alpha);
        const reference = bruteForceDual(points, upper, 0.02);
        expect(achieved).toBeGreaterThanOrEqual(reference - 1e-3);
    });

    it("satisfies the KKT conditions on the default input", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run({ ...input, iterations: 1200, learningRate: 1 })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const alpha = final?.["alpha"] as number[];
        const w = final?.["w"] as number[];
        const rho = Number(final?.["rho"]);
        const upper = 1 / (input.nu * input.points.length);
        expect(alpha.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
        for (const value of alpha) {
            expect(value).toBeGreaterThanOrEqual(-1e-9);
            expect(value).toBeLessThanOrEqual(upper + 1e-9);
        }
        const reconstructed: Point = [0, 0];
        input.points.forEach((point, index) => {
            const weight = alpha[index] ?? 0;
            reconstructed[0] += weight * point[0];
            reconstructed[1] += weight * point[1];
        });
        expect(reconstructed[0]).toBeCloseTo(w[0] ?? 0, 5);
        expect(reconstructed[1]).toBeCloseTo(w[1] ?? 0, 5);
        input.points.forEach((point, index) => {
            const score = point[0] * (w[0] ?? 0) + point[1] * (w[1] ?? 0);
            const weight = alpha[index] ?? 0;
            if (weight > 1e-6 && weight < upper - 1e-6) {
                expect(Math.abs(score - rho)).toBeLessThan(5e-2);
            } else if (weight <= 1e-6) {
                expect(score).toBeGreaterThanOrEqual(rho - 5e-2);
            } else {
                expect(score).toBeLessThanOrEqual(rho + 5e-2);
            }
        });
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
