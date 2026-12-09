/**
 * deming-regression.test.ts - Brute-force minimization of the weighted
 * orthogonal-distance objective, centroid property, frame shape, determinism,
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./deming-regression";
import type { VisualFrame } from "@/types";

type Point = [number, number];

interface Input {
    points: Point[];
    delta: number;
}

/** Weighted orthogonal objective as a function of slope, with the optimal intercept. */
function objective(beta: number, points: Point[], delta: number): number {
    const n = points.length;
    const meanX = points.reduce((sum, [x]) => sum + x, 0) / n;
    const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n;
    const intercept = meanY - beta * meanX;
    return points.reduce((sum, [x, y]) => {
        const residual = y - (intercept + beta * x);
        return sum + (residual * residual) / (delta + beta * beta);
    }, 0);
}

function goldenMin(f: (x: number) => number, a: number, b: number, iterations = 200): number {
    const phi = (Math.sqrt(5) - 1) / 2;
    let lo = a;
    let hi = b;
    let c = hi - phi * (hi - lo);
    let d = lo + phi * (hi - lo);
    let fc = f(c);
    let fd = f(d);
    for (let i = 0; i < iterations; i += 1) {
        if (fc < fd) {
            hi = d;
            d = c;
            fd = fc;
            c = hi - phi * (hi - lo);
            fc = f(c);
        } else {
            lo = c;
            c = d;
            fc = fd;
            d = lo + phi * (hi - lo);
            fd = f(d);
        }
    }
    return (lo + hi) / 2;
}

function referenceSlope(points: Point[], delta: number): number {
    let best = -50;
    let bestValue = Infinity;
    for (let beta = -50; beta <= 50; beta += 0.05) {
        const value = objective(beta, points, delta);
        if (value < bestValue) {
            bestValue = value;
            best = beta;
        }
    }
    return goldenMin((beta) => objective(beta, points, delta), best - 0.1, best + 0.1);
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(9);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("DemingRegression", () => {
    it("matches brute-force minimization of the weighted distance objective", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames);
        const slope = Number(frames[frames.length - 1]?.meta["slope"]);
        expect(slope).toBeCloseTo(referenceSlope(input.points, input.delta), 6);
    });

    it("passes the fitted line through the centroid", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        const meta = frames[frames.length - 1]?.meta;
        const slope = Number(meta?.["slope"]);
        const intercept = Number(meta?.["intercept"]);
        const meanX = input.points.reduce((sum, [x]) => sum + x, 0) / input.points.length;
        const meanY = input.points.reduce((sum, [, y]) => sum + y, 0) / input.points.length;
        expect(intercept + slope * meanX).toBeCloseTo(meanY, 12);
        expect(frames[frames.length - 1]?.edges.length).toBe(1);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(9);
        expect(generator.next().done).toBe(true);
    });
});
