/**
 * vandermonde-matrix.test.ts - Independent power-sum reference for polynomial
 * evaluation, frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./vandermonde-matrix";
import type { VisualFrame } from "@/types";

function evalAt(coefficients: number[], x: number): number {
    let total = 0;
    for (let j = 0; j < coefficients.length; j += 1) total += (coefficients[j] ?? 0) * x ** j;
    return total;
}

function vandermonde(points: number[], coefficients: number[]): number[][] {
    return points.map((x) => coefficients.map((_, j) => x ** j));
}

function checkFrames(frames: VisualFrame[], points: number, columns: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(points * columns);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Vandermonde Matrix", () => {
    it("matches a naive power-sum evaluation on the default input", () => {
        const input = mod.defaultInput as { points: number[]; coefficients: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length, input.coefficients.length);
        const last = frames[frames.length - 1]?.meta;
        expect(last?.["evaluations"]).toEqual(input.points.map((x) => evalAt(input.coefficients, x)));
        expect(last?.["matrix"]).toEqual(vandermonde(input.points, input.coefficients));
    });

    it("handles repeated points, a constant polynomial, and negative points", () => {
        const cases = [
            { points: [1, 1, 1], coefficients: [5] },
            { points: [0], coefficients: [7, 2, 3] },
            { points: [-2, 5], coefficients: [1, 1, 1, 1] },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames, c.points.length, c.coefficients.length);
            const last = frames[frames.length - 1]?.meta;
            expect(last?.["evaluations"]).toEqual(c.points.map((x) => evalAt(c.coefficients, x)));
            expect(last?.["matrix"]).toEqual(vandermonde(c.points, c.coefficients));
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
