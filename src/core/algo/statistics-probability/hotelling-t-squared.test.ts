/**
 * hotelling-t-squared.test.ts - Brute-force quadratic form, F transform, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./hotelling-t-squared";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    mu0: number[];
}

function inverse2(m: number[][]): number[][] {
    const a = m[0]?.[0] ?? 0;
    const b = m[0]?.[1] ?? 0;
    const c = m[1]?.[0] ?? 0;
    const d = m[1]?.[1] ?? 0;
    const det = a * d - b * c;
    return [[d / det, -b / det], [-c / det, a / det]];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(input.points.length + 2);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Hotelling's T-Squared", () => {
    it("matches a direct two-dimensional computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const final = frames[frames.length - 1]!.meta;
        const mean = final["mean"] as number[];
        const mu0 = final["mu0"] as number[];
        const cov = final["cov"] as number[][];
        const diff = mean.map((v, i) => v - (mu0[i] ?? 0));
        const inv = inverse2(cov);
        let quadratic = 0;
        for (let i = 0; i < diff.length; i += 1) {
            for (let j = 0; j < diff.length; j += 1) quadratic += (diff[i] ?? 0) * (inv[i]?.[j] ?? 0) * (diff[j] ?? 0);
        }
        const t2 = input.points.length * quadratic;
        expect(Number(final["t2"])).toBeCloseTo(t2, 10);
        const f = ((input.points.length - 2) / (2 * (input.points.length - 1))) * t2;
        expect(Number(final["f"])).toBeCloseTo(f, 10);
        expect(Number(final["pValue"])).toBeGreaterThanOrEqual(0);
        expect(Number(final["pValue"])).toBeLessThanOrEqual(1);
    });

    it("leaves T-squared at zero when the mean equals mu0", () => {
        const points = [[1, 1], [3, 3], [1, 3], [3, 1]];
        const final = [...mod.run({ points, mu0: [2, 2] })].pop()!.meta;
        expect(Number(final["t2"])).toBeCloseTo(0, 10);
        expect(Number(final["pValue"])).toBeCloseTo(1, 10);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
