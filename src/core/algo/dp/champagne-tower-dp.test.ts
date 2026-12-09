/**
 * champagne-tower-dp.test.ts - Recursive cross-check and shape tests.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./champagne-tower-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function recursiveAmount(poured: number, row: number, col: number): number {
    if (row < 0 || col < 0 || col > row) return 0;
    if (row === 0) return poured;
    const left = Math.max(0, recursiveAmount(poured, row - 1, col - 1) - 1) / 2;
    const right = Math.max(0, recursiveAmount(poured, row - 1, col) - 1) / 2;
    return left + right;
}

describe("ChampagneTowerDp", () => {
    it("matches the recursive physical simulation on many targets", () => {
        for (let row = 0; row <= 5; row += 1) {
            for (let col = 0; col <= row; col += 1) {
                const poured = 6;
                const frames = collect({ poured, queryRow: row, queryCol: col });
                const last = frames[frames.length - 1];
                const expected = Math.min(1, recursiveAmount(poured, row, col));
                expect(last?.meta.answer).toBeCloseTo(expected, 9);
            }
        }
    });

    it("is left-right symmetric", () => {
        const left = collect({ poured: 5, queryRow: 6, queryCol: 2 });
        const right = collect({ poured: 5, queryRow: 6, queryCol: 4 });
        expect(left[left.length - 1]?.meta.answer).toBeCloseTo(
            right[right.length - 1]?.meta.answer as number,
            9,
        );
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
