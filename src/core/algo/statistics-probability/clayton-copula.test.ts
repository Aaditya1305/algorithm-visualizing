/**
 * clayton-copula.test.ts - Independent surface, boundary and monotonicity
 * properties, tail dependence, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./clayton-copula";
import type { VisualFrame } from "@/types";

interface Input {
    theta: number;
    grid: number;
}

function referenceC(u: number, v: number, theta: number): number {
    return Math.pow(Math.pow(u, -theta) + Math.pow(v, -theta) - 1, -1 / theta);
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], grid: number): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(grid * grid);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ClaytonCopula", () => {
    it("matches the independent copula formula on every cell", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames, input.grid);
        const matrix = frames[4]?.meta["cMatrix"] as number[][];
        const us = Array.from({ length: input.grid }, (_v, k) => (k + 1) / input.grid);
        for (let r = 0; r < input.grid; r += 1) {
            for (let c = 0; c < input.grid; c += 1) {
                expect(matrix[r]![c]).toBeCloseTo(referenceC(us[r]!, us[c]!, input.theta), 12);
            }
        }
    });

    it("satisfies the boundary identity and monotonicity", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        expect(Number(frames[5]?.meta["maxBoundaryError"])).toBeLessThan(1e-12);
        const matrix = frames[4]?.meta["cMatrix"] as number[][];
        for (let r = 1; r < input.grid; r += 1) {
            for (let c = 0; c < input.grid; c += 1) {
                expect(matrix[r]![c]!).toBeGreaterThanOrEqual(matrix[r - 1]![c]!);
            }
        }
    });

    it("reports the lower-tail dependence coefficient", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        expect(Number(frames[6]?.meta["tailDependence"])).toBeCloseTo(
            Math.pow(2, -1 / input.theta),
            12,
        );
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
