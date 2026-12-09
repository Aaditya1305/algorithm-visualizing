/** mixture-density-network.test.ts - Density formula, normalization, responsibilities, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { gaussianPdf, mixtureDensity } from "./mixture-density-network";
import type { VisualFrame } from "@/types";

interface Input {
    weights: number[];
    means: number[];
    sigmas: number[];
    yValues: number[];
    y: number;
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Mixture Density Network", () => {
    it("matches a brute-force evaluation of the mixture density", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.yValues.length);
        const final = frames[frames.length - 1]?.meta;
        const density = final?.["density"] as number[];
        input.yValues.forEach((y, index) => {
            const expected = input.weights.reduce(
                (sum, weight, k) =>
                    sum + weight * gaussianPdf(y, input.means[k] ?? 0, input.sigmas[k] ?? 1),
                0,
            );
            expect(density[index]).toBeCloseTo(expected, 10);
        });
    });

    it("normalizes the mixture and its responsibilities", () => {
        const input = mod.defaultInput as Input;
        const final = [...mod.run(input)].pop()?.meta;
        const weights = final?.["weights"] as number[];
        const responsibilities = final?.["responsibilities"] as number[];
        expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        expect(responsibilities.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        expect(responsibilities.every((r) => r >= 0 && r <= 1)).toBe(true);
    });

    it("integrates to one over the real line", () => {
        const input = mod.defaultInput as Input;
        const lo = -20;
        const hi = 20;
        const stepSize = 0.01;
        let area = 0;
        for (let y = lo; y < hi; y += stepSize) {
            area +=
                (mixtureDensity(y, input.weights, input.means, input.sigmas) +
                    mixtureDensity(y + stepSize, input.weights, input.means, input.sigmas)) *
                0.5 *
                stepSize;
        }
        expect(area).toBeCloseTo(1, 2);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(mod.defaultInput)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
