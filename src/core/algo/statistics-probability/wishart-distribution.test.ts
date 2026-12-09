/**
 * wishart-distribution.test.ts - Bartlett reconstruction, symmetry, positivity.
 */

import { describe, expect, it } from "vitest";
import mod from "./wishart-distribution";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], dim: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(dim * dim);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function leadingMinorsPositive(matrix: number[][]): boolean {
    const n = matrix.length;
    for (let size = 1; size <= n; size += 1) {
        const sub = matrix.slice(0, size).map((row) => row.slice(0, size));
        if (determinant(sub) <= 0) return false;
    }
    return true;
}

function determinant(matrix: number[][]): number {
    const n = matrix.length;
    if (n === 0) return 1;
    if (n === 1) return matrix[0]?.[0] ?? 0;
    let total = 0;
    for (let col = 0; col < n; col += 1) {
        const minor = matrix.slice(1).map((row) => row.filter((_, j) => j !== col));
        total += (col % 2 === 0 ? 1 : -1) * (matrix[0]?.[col] ?? 0) * determinant(minor);
    }
    return total;
}

describe("Wishart Distribution", () => {
    it("reconstructs W from B and stays symmetric positive definite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const dim = 3;
        checkFrames(frames, dim);
        const final = frames[frames.length - 1]!.meta;
        const b = final["b"] as number[][];
        const w = final["wishart"] as number[][];
        for (let i = 0; i < dim; i += 1) {
            for (let j = 0; j < dim; j += 1) {
                let reference = 0;
                for (let k = 0; k < dim; k += 1) reference += (b[i]?.[k] ?? 0) * (b[j]?.[k] ?? 0);
                expect(w[i]?.[j]).toBeCloseTo(reference, 10);
                expect(w[i]?.[j]).toBeCloseTo(w[j]?.[i] ?? 0, 12);
            }
        }
        expect(leadingMinorsPositive(w)).toBe(true);
    });

    it("supports a smaller matrix with a different seed", () => {
        const frames = [...mod.run({ df: 4, scale: [[1, 0.5], [0.5, 1]], seed: 99 })];
        checkFrames(frames, 2);
        const final = frames[frames.length - 1]!.meta;
        const w = final["wishart"] as number[][];
        expect((w[0]?.[0] ?? 0) + (w[1]?.[1] ?? 0)).toBeGreaterThan(0);
        expect(w[0]?.[1]).toBeCloseTo(w[1]?.[0] ?? 0, 12);
    });

    it("is deterministic for a fixed seed", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
