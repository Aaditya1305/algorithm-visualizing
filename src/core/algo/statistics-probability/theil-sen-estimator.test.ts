/**
 * theil-sen-estimator.test.ts - Independent median-of-slopes check, translation
 * invariance, robustness against OLS, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./theil-sen-estimator";
import type { VisualFrame } from "@/types";

type Point = [number, number];

const points: Point[] = [
    [1, 2.1],
    [2, 3.9],
    [3, 6.2],
    [4, 7.8],
    [5, 10.1],
    [6, 12.0],
    [7, 15.5],
    [8, 16.0],
];

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

function referenceSlope(data: Point[]): number {
    const slopes: number[] = [];
    for (let i = 0; i < data.length; i += 1) {
        for (let j = i + 1; j < data.length; j += 1) {
            const left = data[i]!;
            const right = data[j]!;
            if (left[0] !== right[0]) slopes.push((right[1] - left[1]) / (right[0] - left[0]));
        }
    }
    return median(slopes);
}

function olsSlope(data: Point[]): number {
    const n = data.length;
    const meanX = data.reduce((sum, [x]) => sum + x, 0) / n;
    const meanY = data.reduce((sum, [, y]) => sum + y, 0) / n;
    let cross = 0;
    let vx = 0;
    for (const [x, y] of data) {
        cross += (x - meanX) * (y - meanY);
        vx += (x - meanX) ** 2;
    }
    return cross / vx;
}

describe("TheilSenEstimator", () => {
    it("covers every pseudocode line with valid entities and edges", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("matches an independent median of pairwise slopes", () => {
        const meta = framesOf(mod.defaultInput).at(-1)?.meta ?? {};
        expect(Number(meta["slope"])).toBeCloseTo(referenceSlope(points), 12);
        expect(Number(meta["intercept"])).toBeCloseTo(median(points.map(([x, y]) => y - referenceSlope(points) * x)), 12);
    });

    it("is translation invariant and more robust than least squares", () => {
        const base = framesOf({ points }).at(-1)?.meta ?? {};
        const shifted = framesOf({ points: points.map(([x, y]) => [x, y + 10] as Point) }).at(-1)?.meta ?? {};
        expect(Number(shifted["slope"])).toBeCloseTo(Number(base["slope"]), 12);
        expect(Number(shifted["intercept"])).toBeCloseTo(Number(base["intercept"]) + 10, 10);

        const clean: Point[] = [
            [1, 3],
            [2, 5],
            [3, 7],
            [4, 9],
            [5, 11],
            [6, 13],
        ];
        const contaminated: Point[] = [...clean, [7, 40]];
        const trueSlope = 2;
        const robust = Number(framesOf({ points: contaminated }).at(-1)?.meta["slope"]);
        const leastSquares = olsSlope(contaminated);
        expect(Math.abs(robust - trueSlope)).toBeLessThan(Math.abs(leastSquares - trueSlope));
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
