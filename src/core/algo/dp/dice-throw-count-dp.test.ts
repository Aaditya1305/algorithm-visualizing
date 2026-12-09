/**
 * dice-throw-count-dp.test.ts - Brute-force outcome enumeration, row-sum
 * property, frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dice-throw-count-dp";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Enumerate every ordered outcome and count the ones hitting the target. */
function bruteForce(rolls: number, faces: number, target: number): number {
    let count = 0;
    const roll = (left: number, sum: number): void => {
        if (left === 0) {
            if (sum === target) count += 1;
            return;
        }
        for (let f = 1; f <= faces; f += 1) roll(left - 1, sum + f);
    };
    roll(rolls, 0);
    return count;
}

describe("Dice Throw Counting", () => {
    it("matches brute force for several dice configurations", () => {
        const cases: Array<[number, number, number]> = [
            [3, 6, 10],
            [2, 6, 7],
            [4, 3, 6],
            [1, 8, 5],
            [0, 6, 0],
        ];
        for (const [rolls, faces, target] of cases) {
            const frames = collect({ rolls, faces, target });
            const last = frames[frames.length - 1];
            expect(last?.meta.ways).toBe(bruteForce(rolls, faces, target));
        }
    });

    it("keeps the row-sum invariant: r dice have faces^r outcomes", () => {
        const frames = collect({ rolls: 4, faces: 6, target: 24 });
        const last = frames[frames.length - 1];
        const table = last?.meta.table as number[][];
        table.forEach((row, r) => {
            const sum = row.reduce((acc, value) => acc + value, 0);
            expect(sum).toBe(6 ** r);
        });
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
