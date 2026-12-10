/**
 * laplace-approximation.test.ts - Closed-form mode and curvature, normalization, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./laplace-approximation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const theta = Number(frame.meta["theta"]);
        expect(theta).toBeGreaterThan(0);
        expect(theta).toBeLessThan(1);
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.y)).toBe(true);
            expect(entity.y).toBeGreaterThanOrEqual(0);
        }
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Laplace Approximation", () => {
    it("recovers the exact Beta mode and curvature", () => {
        const cases: Array<[number, number]> = [
            [8, 5],
            [2, 5],
            [5, 2],
            [3, 3],
            [1.5, 4],
        ];
        for (const [a, b] of cases) {
            const frames = [...mod.run({ a, b, start: 0.4, gridPoints: 48 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            const mode = (a - 1) / (a + b - 2);
            const variance = 1 / ((a - 1) / mode ** 2 + (b - 1) / (1 - mode) ** 2);
            expect(Number(final.meta["theta"])).toBeCloseTo(mode, 6);
            expect(Number(final.meta["variance"])).toBeCloseTo(variance, 6);
            expect(Number(final.meta["firstDerivative"])).toBeCloseTo(0, 6);
            expect(Number(final.meta["secondDerivative"])).toBeCloseTo(-1 / variance, 4);
        }
    });

    it("produces a normalized Gaussian over the unit interval", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const theta = Number(final.meta["theta"]);
        const variance = Number(final.meta["variance"]);
        expect(variance).toBeGreaterThan(0);
        const steps = 20000;
        let area = 0;
        for (let i = 0; i < steps; i += 1) {
            const x = (i + 0.5) / steps;
            area += Math.exp(-0.5 * ((x - theta) ** 2) / variance) / Math.sqrt(2 * Math.PI * variance) / steps;
        }
        expect(area).toBeGreaterThan(0.98);
        expect(area).toBeLessThan(1.02);
        expect(Number(final.meta["gaussianArea"])).toBeGreaterThan(0.8);
        expect(Number(final.meta["gaussianArea"])).toBeLessThan(1.2);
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
