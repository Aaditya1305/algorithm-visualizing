/**
 * catmull-rom-spline.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./catmull-rom-spline";

type Pt = [number, number];

function reference(points: Pt[], segment: number, t: number): Pt {
    const n = points.length;
    const p0 = points[Math.max(0, segment - 1)] ?? [0, 0];
    const p1 = points[segment] ?? [0, 0];
    const p2 = points[segment + 1] ?? [0, 0];
    const p3 = points[Math.min(n - 1, segment + 2)] ?? [0, 0];
    const t2 = t * t;
    const t3 = t2 * t;
    const axis = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    return [axis(p0[0], p1[0], p2[0], p3[0]), axis(p0[1], p1[1], p2[1], p3[1])];
}

function collect(): Generator<VisualFrame, void, unknown> {
    return mod.run(mod.defaultInput);
}

describe("CatmullRomSpline", () => {
    it("matches the closed-form segment formula at every sample", () => {
        const points = (mod.defaultInput as { points: Pt[] }).points;
        let samples = 0;
        for (const frame of collect()) {
            if (frame.codeLineNumber !== 5) {
                continue;
            }
            samples += 1;
            const segment = frame.meta.segment as number;
            const t = frame.meta.t as number;
            const point = frame.meta.point as number[];
            const expected = reference(points, segment, t);
            expect(point[0]).toBeCloseTo(expected[0], 9);
            expect(point[1]).toBeCloseTo(expected[1], 9);
        }
        expect(samples).toBe((points.length - 1) * 4);
    });

    it("interpolates each control point at t = 0", () => {
        const points = (mod.defaultInput as { points: Pt[] }).points;
        for (const frame of collect()) {
            if (frame.codeLineNumber === 5 && frame.meta.t === 0) {
                const segment = frame.meta.segment as number;
                const point = frame.meta.point as number[];
                const control = points[segment] ?? [0, 0];
                expect(point[0]).toBeCloseTo(control[0], 9);
                expect(point[1]).toBeCloseTo(control[1], 9);
            }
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
