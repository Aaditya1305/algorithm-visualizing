/**
 * shapiro-wilk-test.test.ts - Bounds, affine invariance, Q-Q shape, Monte Carlo
 * determinism, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./shapiro-wilk-test";
import type { VisualFrame } from "@/types";

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalW(frames: VisualFrame[]): number {
    return Number(frames.at(-1)?.meta["W"]);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(n);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ShapiroWilkTest", () => {
    it("covers every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        const lines = [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
        expect(lines).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("stays within zero and one and is invariant to positive affine shifts", () => {
        const sample = [2.1, 1.8, 2.4, 2.0, 2.2, 1.9, 2.3, 2.05, 1.95, 2.15];
        const base = framesOf({ sample });
        checkFrames(base, sample.length);
        const w = finalW(base);
        expect(w).toBeGreaterThan(0);
        expect(w).toBeLessThanOrEqual(1);
        const shifted = framesOf({ sample: sample.map((value) => 3 * value + 7) });
        expect(finalW(shifted)).toBeCloseTo(w, 10);
        const reflected = framesOf({ sample: sample.map((value) => -value) });
        expect(finalW(reflected)).toBeCloseTo(w, 10);
    });

    it("gives a large statistic for symmetric data and a valid p-value", () => {
        const symmetric = framesOf({ sample: [-2, -1, 0, 1, 2] });
        expect(finalW(symmetric)).toBeGreaterThan(0.9);
        const meta = symmetric.at(-1)?.meta ?? {};
        const p = Number(meta["p"]);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
    });

    it("is deterministic for the same seed and W ignores the seed", () => {
        const first = framesOf({ sample: [1, 2, 3, 4, 10] });
        const second = framesOf({ sample: [1, 2, 3, 4, 10] });
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const otherSeed = framesOf({ sample: [1, 2, 3, 4, 10], seed: 99 });
        expect(finalW(otherSeed)).toBeCloseTo(finalW(first), 12);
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
