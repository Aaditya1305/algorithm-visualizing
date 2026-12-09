/**
 * kuiper-test.test.ts - Brute-force statistic, bounds, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./kuiper-test";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[];
    distribution?: string;
}

function reference(data: number[]): { v: number; dPlus: number; dMinus: number } {
    const sorted = [...data].sort((a, b) => a - b);
    const n = sorted.length;
    let dPlus = 0;
    let dMinus = 0;
    for (let i = 0; i < n; i += 1) {
        const f = Math.min(1, Math.max(0, sorted[i] ?? 0));
        dPlus = Math.max(dPlus, (i + 1) / n - f);
        dMinus = Math.max(dMinus, f - i / n);
    }
    return { v: dPlus + dMinus, dPlus, dMinus };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.data.length);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Kuiper's Test", () => {
    it("matches a brute-force statistic on several samples", () => {
        const cases: number[][] = [
            [0.12, 0.45, 0.33, 0.78, 0.55, 0.91, 0.27, 0.64, 0.05, 0.71],
            [0.5, 0.5, 0.5, 0.5],
            [0.01, 0.02, 0.03, 0.97, 0.98, 0.99],
            [0.2, 0.8],
        ];
        for (const data of cases) {
            const frames = [...mod.run({ data })];
            checkFrames(frames, { data });
            const expected = reference(data);
            const final = frames[frames.length - 1]!.meta;
            expect(Number(final["dPlus"])).toBeCloseTo(expected.dPlus, 12);
            expect(Number(final["dMinus"])).toBeCloseTo(expected.dMinus, 12);
            expect(Number(final["v"])).toBeCloseTo(expected.v, 12);
            expect(Number(final["v"])).toBeGreaterThanOrEqual(0);
            expect(Number(final["v"])).toBeLessThanOrEqual(2);
            expect(Number(final["pValue"])).toBeGreaterThanOrEqual(0);
            expect(Number(final["pValue"])).toBeLessThanOrEqual(1);
        }
    });

    it("gives a small p-value for a strongly non-uniform sample", () => {
        const clustered = [0.5, 0.51, 0.52, 0.53, 0.54, 0.55, 0.56, 0.57];
        const final = [...mod.run({ data: clustered })].pop()!.meta;
        expect(Number(final["v"])).toBeGreaterThan(0.4);
        expect(Number(final["pValue"])).toBeLessThan(0.1);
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
