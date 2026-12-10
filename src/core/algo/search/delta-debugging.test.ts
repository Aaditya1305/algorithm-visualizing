/**
 * delta-debugging.test.ts – Brute-force minimality tests.
 *
 * The oracle enumerates every subset of the original input, keeps the failing
 * ones, and finds the smallest failing size. ddmin must return a failing input
 * of that size, and removing any single element must make the failure vanish.
 */

import { describe, expect, it } from "vitest";
import deltaDebugging from "./delta-debugging";

function drain(input: unknown) {
    return [...deltaDebugging.run(input)];
}

function fails(values: string[]): boolean {
    return values.includes("x") && values.includes("y");
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

describe("DeltaDebugging", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(deltaDebugging.defaultInput);
        const pseudo = deltaDebugging.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(deltaDebugging.defaultInput);
        const second = drain(deltaDebugging.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("returns a 1-minimal failing input of the smallest possible size", () => {
        const inputs = [
            ["x", "a", "b", "c", "y"],
            ["x", "y"],
            ["a", "x", "b", "y", "c", "x", "d", "y"],
            ["x", "a", "b", "c"],
            ["p", "q", "r"],
        ];

        for (const items of inputs) {
            const result = String(drain({ items }).at(-1)?.meta.result ?? "");
            const values = [...result];

            // The oracle: every subset, its failing ones, and the smallest size.
            const n = items.length;
            let smallest = Infinity;
            for (let mask = 0; mask < 1 << n; mask += 1) {
                const subset = items.filter((_, index) => ((mask >> index) & 1) === 1);
                if (fails(subset)) {
                    smallest = Math.min(smallest, subset.length);
                }
            }

            if (smallest === Infinity) {
                expect(values.length).toBe(items.length);
                expect(fails(values)).toBe(false);
                continue;
            }

            expect(fails(values)).toBe(true);
            expect(values.length).toBe(smallest);
            for (let index = 0; index < values.length; index += 1) {
                const withoutOne = values.filter((_, other) => other !== index);
                expect(fails(withoutOne)).toBe(false);
            }
        }
    });
});
