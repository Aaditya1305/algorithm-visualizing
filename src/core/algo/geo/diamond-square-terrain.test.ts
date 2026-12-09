/**
 * diamond-square-terrain.test.ts - Range, size, and determinism tests.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./diamond-square-terrain";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function finalHeights(input: unknown = mod.defaultInput): number[][] {
    const frames = collect(input);
    return frames[frames.length - 1]?.meta.heights as number[][];
}

describe("DiamondSquareTerrain", () => {
    it("produces a full normalized heightfield", () => {
        const heights = finalHeights();
        expect(heights).toHaveLength(9);
        let min = Number.POSITIVE_INFINITY;
        let max = Number.NEGATIVE_INFINITY;
        for (const row of heights) {
            expect(row).toHaveLength(9);
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(1);
                min = Math.min(min, value);
                max = Math.max(max, value);
            }
        }
        expect(min).toBeCloseTo(0, 12);
        expect(max).toBeCloseTo(1, 12);
    });

    it("depends on the seed but not on repeated calls", () => {
        const a = finalHeights({ size: 9, roughness: 0.55, seed: 7 });
        const b = finalHeights({ size: 9, roughness: 0.55, seed: 7 });
        const c = finalHeights({ size: 9, roughness: 0.55, seed: 8 });
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
