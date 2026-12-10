/**
 * toeplitz-matrix.test.ts - Independent dense reference for the Toeplitz
 * matrix-vector product, frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./toeplitz-matrix";
import type { VisualFrame } from "@/types";

function dense(row: number[], col: number[]): number[][] {
    const n = Math.min(row.length, col.length);
    const out: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const line: number[] = [];
        for (let j = 0; j < n; j += 1) line.push(j >= i ? row[j - i] ?? 0 : col[i - j] ?? 0);
        out.push(line);
    }
    return out;
}

function matvec(m: number[][], x: number[]): number[] {
    return m.map((line) => line.reduce((sum, v, j) => sum + v * (x[j] ?? 0), 0));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Toeplitz Matrix", () => {
    it("matches a dense reference matvec on the default input", () => {
        const input = mod.defaultInput as { row: number[]; col: number[]; x: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["y"]).toEqual(matvec(dense(input.row, input.col), input.x));
    });

    it("matches the reference on other shapes", () => {
        const cases = [
            { row: [2], col: [2], x: [5] },
            { row: [1, -2, 4], col: [1, 3, 0], x: [2, 1, -1] },
            { row: [0, 5, 1, 2], col: [0, 7, -3, 4], x: [1, 0, 2, 1] },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["y"]).toEqual(matvec(dense(c.row, c.col), c.x));
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
