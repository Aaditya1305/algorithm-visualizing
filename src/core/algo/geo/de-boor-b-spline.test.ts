/**
 * de-boor-b-spline.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./de-boor-b-spline";

type Pt = [number, number];

interface Input {
    points: Pt[];
    degree: number;
    knots: number[];
    samples: number[];
}

function basis(i: number, p: number, u: number, knots: number[]): number {
    if (p === 0) {
        const left = knots[i] ?? 0;
        const right = knots[i + 1] ?? 0;
        return left <= u && u < right ? 1 : 0;
    }
    let value = 0;
    const leftDen = (knots[i + p] ?? 0) - (knots[i] ?? 0);
    if (Math.abs(leftDen) > 1e-12) {
        value += ((u - (knots[i] ?? 0)) / leftDen) * basis(i, p - 1, u, knots);
    }
    const rightDen = (knots[i + p + 1] ?? 0) - (knots[i + 1] ?? 0);
    if (Math.abs(rightDen) > 1e-12) {
        value += (((knots[i + p + 1] ?? 0) - u) / rightDen) * basis(i + 1, p - 1, u, knots);
    }
    return value;
}

function referencePoint(input: Input, u: number): Pt {
    let x = 0;
    let y = 0;
    for (let i = 0; i < input.points.length; i += 1) {
        const w = basis(i, input.degree, u, input.knots);
        const point = input.points[i] ?? [0, 0];
        x += w * point[0];
        y += w * point[1];
    }
    return [x, y];
}

function collect(): Generator<VisualFrame, void, unknown> {
    return mod.run(mod.defaultInput);
}

describe("DeBoorBSpline", () => {
    it("matches the Cox-de Boor basis expansion at every sample", () => {
        const input = mod.defaultInput as Input;
        const evaluated: Array<{ u: number; point: number[] }> = [];
        for (const frame of collect()) {
            if (frame.codeLineNumber === 7) {
                evaluated.push({
                    u: frame.meta.u as number,
                    point: frame.meta.point as number[],
                });
            }
        }
        expect(evaluated.length).toBe(input.samples.length);
        for (const entry of evaluated) {
            const expected = referencePoint(input, entry.u);
            expect(entry.point[0]).toBeCloseTo(expected[0], 9);
            expect(entry.point[1]).toBeCloseTo(expected[1], 9);
        }
    });

    it("expresses each point as a convex combination of control points", () => {
        const input = mod.defaultInput as Input;
        for (const u of input.samples) {
            let total = 0;
            for (let i = 0; i < input.points.length; i += 1) {
                const w = basis(i, input.degree, u, input.knots);
                expect(w).toBeGreaterThanOrEqual(-1e-12);
                total += w;
            }
            expect(total).toBeCloseTo(1, 9);
        }
    });

    it("emits well-formed frames", () => {
        const frames = [...collect()];
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("terminates and is deterministic", () => {
        const first = [...collect()].map((f) => f.description);
        const second = [...collect()].map((f) => f.description);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(second);
    });
});
