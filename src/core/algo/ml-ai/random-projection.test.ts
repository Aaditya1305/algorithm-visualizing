/**
 * random-projection.test.ts - Seeded determinism, linearity, an independent
 * matrix multiply, expected norm preservation, frame shape, line coverage, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { gaussianMatrix, mulberry32, projectPoints } from "./random-projection";
import type { VisualFrame } from "@/types";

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
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Random Projection", () => {
    it("produces a deterministic seeded matrix and generator", () => {
        expect(gaussianMatrix(7, 3, 4)).toEqual(gaussianMatrix(7, 3, 4));
        expect(gaussianMatrix(7, 3, 4)).not.toEqual(gaussianMatrix(8, 3, 4));
        const uniform = mulberry32(42);
        const again = mulberry32(42);
        for (let i = 0; i < 5; i += 1) expect(uniform()).toBe(again());

        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("matches an independent matrix multiply and is linear", () => {
        const points = [[1, -2, 0.5], [0, 1, 3], [-1, 0, 2]];
        const matrix = gaussianMatrix(99, 3, 3);
        const projected = projectPoints(points, matrix);
        points.forEach((point, i) => {
            for (let j = 0; j < 3; j += 1) {
                const manual = point.reduce((acc, x, l) => acc + x * matrix[l][j], 0);
                expect(projected[i][j]).toBeCloseTo(manual, 12);
            }
        });
        const a = [1, 2, -1];
        const b = [-3, 0.5, 2];
        const sum = a.map((x, i) => x + b[i]);
        const pa = projectPoints([a], matrix)[0];
        const pb = projectPoints([b], matrix)[0];
        const ps = projectPoints([sum], matrix)[0];
        ps.forEach((v, j) => expect(v).toBeCloseTo(pa[j] + pb[j], 10));
        projectPoints([[0, 0, 0]], matrix)[0].forEach((v) => expect(v).toBeCloseTo(0, 12));
    });

    it("preserves squared lengths in expectation over seeded matrices", () => {
        const x = [1, -2, 0.5];
        const original = x.reduce((a, v) => a + v * v, 0);
        const d = x.length;
        const k = 8;
        let total = 0;
        const trials = 300;
        for (let seed = 1; seed <= trials; seed += 1) {
            const projected = projectPoints([x], gaussianMatrix(seed, d, k))[0];
            total += projected.reduce((a, v) => a + v * v, 0);
        }
        expect(total / trials).toBeCloseTo(original, 1);
        expect(Math.abs(total / trials - original) / original).toBeLessThan(0.06);
    });

    it("renders valid frames and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
