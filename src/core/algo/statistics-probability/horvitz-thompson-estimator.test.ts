/**
 * horvitz-thompson-estimator.test.ts - Brute-force special cases, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./horvitz-thompson-estimator";
import type { VisualFrame } from "@/types";

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const lineCount = mod.pseudocode?.length ?? 0;
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lineCount);
        usedLines.add(frame.codeLineNumber as number);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Horvitz-Thompson Estimator", () => {
    it("reduces to the ordinary total when every unit is certain", () => {
        const values = [4, 7, 1, 9];
        const frames = [...mod.run({ values, inclusion: values.map(() => 1) })];
        checkFrames(frames);
        const expected = values.reduce((a, b) => a + b, 0);
        expect(Number(finalMeta(frames)["total"])).toBeCloseTo(expected, 10);
    });

    it("scales the ordinary sum by one over a common probability", () => {
        const values = [4, 7, 1, 9];
        const p = 0.25;
        const frames = [...mod.run({ values, inclusion: values.map(() => p) })];
        const expected = values.reduce((a, b) => a + b, 0) / p;
        expect(Number(finalMeta(frames)["total"])).toBeCloseTo(expected, 10);
    });

    it("accumulates exactly the prefix sums of the weighted contributions", () => {
        const values = [10, 20, 30];
        const inclusion = [0.5, 0.25, 0.1];
        const frames = [...mod.run({ values, inclusion })];
        const contributions = values.map((v, i) => v / inclusion[i]);
        const runningFrames = frames.filter((f) => f.meta["index"] !== undefined && f.codeLineNumber === 2);
        runningFrames.forEach((frame, i) => {
            const prefix = contributions.slice(0, i + 1).reduce((a, b) => a + b, 0);
            expect(Number(frame.meta["total"])).toBeCloseTo(prefix, 10);
        });
        expect(Number(finalMeta(frames)["total"])).toBeCloseTo(contributions.reduce((a, b) => a + b, 0), 10);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
