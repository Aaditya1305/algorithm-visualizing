/**
 * relevance-vector-machine.test.ts - Posterior solve, sparsity property, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./relevance-vector-machine";
import type { VisualFrame } from "@/types";

interface Input {
    samples: number[][];
    targets: number[];
    maxIterations: number;
    tolerance: number;
}

/** Independent linear solve by Gaussian elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col] ?? 0) > Math.abs(a[pivot]![col] ?? 0)) pivot = row;
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const p = a[col]![col] ?? 0;
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = (a[row]![col] ?? 0) / p;
            if (factor !== 0) {
                for (let j = col; j <= n; j += 1) {
                    a[row]![j] = (a[row]![j] ?? 0) - factor * (a[col]![j] ?? 0);
                }
            }
        }
    }
    return a.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["mu"]).toBeInstanceOf(Array);
        expect(frame.meta["alpha"]).toBeInstanceOf(Array);
        expect(frame.meta["beta"]).toBeTypeOf("number");
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Relevance Vector Machine", () => {
    it("matches an independent posterior solve for the final precisions", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const alpha = final.meta["alpha"] as number[];
        const mu = final.meta["mu"] as number[];
        const beta = Number(final.meta["beta"]);

        const m = alpha.length;
        const phi = input.samples.map((row) => [1, ...row]);
        const gram = Array.from({ length: m }, () => new Array<number>(m).fill(0));
        const rhs = new Array<number>(m).fill(0);
        for (let i = 0; i < m; i += 1) {
            for (let j = 0; j < m; j += 1) {
                gram[i]![j] = beta * input.samples.reduce((sum, _row, k) => sum + (phi[k]![i] ?? 0) * (phi[k]![j] ?? 0), 0);
            }
            gram[i]![i] = (gram[i]![i] ?? 0) + alpha[i]!;
            rhs[i] = beta * input.samples.reduce((sum, _row, k) => sum + (phi[k]![i] ?? 0) * input.targets[k]!, 0);
        }
        const expected = solve(gram, rhs);
        for (let i = 0; i < m; i += 1) {
            expect(mu[i]).toBeCloseTo(expected[i]!, 6);
        }
    });

    it("prunes the irrelevant features and fits the signal", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const alpha = final.meta["alpha"] as number[];
        const mu = final.meta["mu"] as number[];
        const active = alpha.map((value, index) => (value < 1e10 ? index : -1)).filter((index) => index >= 0);
        expect(active).toContain(0);
        expect(active).toContain(1);
        expect(active).not.toContain(2);
        expect(active).not.toContain(3);
        expect(Math.abs(mu[1] ?? 0)).toBeGreaterThan(1);
        const rmse = Math.sqrt(
            input.samples.reduce((sum, row, k) => {
                const prediction = mu.reduce((acc, weight, j) => acc + weight * (j === 0 ? 1 : row[j - 1] ?? 0), 0);
                return sum + (prediction - input.targets[k]!) ** 2;
            }, 0) / input.samples.length,
        );
        expect(rmse).toBeLessThan(1);
    });

    it("keeps gamma within zero and one and counts active bases", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        for (const frame of frames) {
            const gamma = frame.meta["gamma"] as number[];
            for (const value of gamma) {
                expect(value).toBeGreaterThanOrEqual(-1e-9);
                expect(value).toBeLessThanOrEqual(1 + 1e-9);
            }
            const alpha = frame.meta["alpha"] as number[];
            const active = alpha.filter((value) => value < 1e12).length;
            expect(frame.meta["active"]).toBe(active);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const b = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(a).toEqual(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
