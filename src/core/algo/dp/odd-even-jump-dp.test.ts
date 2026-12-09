/**
 * odd-even-jump-dp.test.ts - Brute-force jump simulation, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./odd-even-jump-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** The jump rule, implemented independently by a linear scan. */
function target(arr: number[], i: number, odd: boolean): number {
    let best = -1;
    for (let j = i + 1; j < arr.length; j += 1) {
        const value = arr[j] ?? 0;
        if (odd ? value < (arr[i] ?? 0) : value > (arr[i] ?? 0)) continue;
        if (best < 0) {
            best = j;
        } else {
            const current = arr[best] ?? 0;
            if (odd ? value <= current : value >= current) best = j;
        }
    }
    return best;
}

function canReach(arr: number[], start: number): boolean {
    let i = start;
    let odd = true;
    for (let guard = 0; guard <= arr.length; guard += 1) {
        if (i === arr.length - 1) return true;
        const next = target(arr, i, odd);
        if (next < 0) return false;
        i = next;
        odd = !odd;
    }
    return false;
}

describe("Odd-Even Jump Reachability", () => {
    it("matches a direct simulation for several arrays", () => {
        const cases = [
            [10, 13, 12, 14, 15],
            [2, 3, 1, 1, 4],
            [5, 1, 3, 4, 2],
            [1, 1, 1, 1],
            [7],
            [4, 2, 9, 3, 8, 1, 6],
        ];
        for (const arr of cases) {
            const frames = collect({ array: arr });
            const last = frames[frames.length - 1];
            const expected = arr.reduce((acc, _, i) => acc + (canReach(arr, i) ? 1 : 0), 0);
            expect(last?.meta.answer).toBe(expected);
            const reachOdd = last?.meta.reachOdd as boolean[];
            expect(reachOdd).toEqual(arr.map((_, i) => canReach(arr, i)));
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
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
