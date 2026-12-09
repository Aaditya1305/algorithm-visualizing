/**
 * arithmetic-slices-count.test.ts - Brute-force slice enumeration, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./arithmetic-slices-count";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count arithmetic slices directly by checking every contiguous range. */
function bruteForce(arr: number[]): number {
    let count = 0;
    for (let i = 0; i < arr.length; i += 1) {
        for (let j = i + 2; j < arr.length; j += 1) {
            const d = (arr[i + 1] ?? 0) - (arr[i] ?? 0);
            let ok = true;
            for (let k = i + 2; k <= j; k += 1) {
                if ((arr[k] ?? 0) - (arr[k - 1] ?? 0) !== d) {
                    ok = false;
                    break;
                }
            }
            if (ok) count += 1;
        }
    }
    return count;
}

describe("Arithmetic Slices", () => {
    it("matches brute force on several arrays", () => {
        const cases = [
            [1, 2, 3, 4],
            [1, 3, 5, 7, 9],
            [1, 2, 4, 8],
            [7, 7, 7, 7, 7],
            [3, 1, 4, 1, 5, 9, 2, 6],
            [2, 4, 6, 8, 10, 3, 5],
        ];
        for (const arr of cases) {
            const frames = collect({ array: arr });
            const last = frames[frames.length - 1];
            expect(last?.meta.total).toBe(bruteForce(arr));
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
