/**
 * adaptive-group-testing.test.ts – Exhaustive property tests.
 *
 * For every small item count and every subset of defective items, the labels
 * produced by the algorithm must match the true subset exactly.
 */

import { describe, expect, it } from "vitest";
import adaptiveGroupTesting from "./adaptive-group-testing";

function drain(input: unknown) {
    return [...adaptiveGroupTesting.run(input)];
}

function lastMeta(frames: ReturnType<typeof drain>) {
    const last = frames[frames.length - 1];
    return last?.meta ?? {};
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

describe("AdaptiveGroupTesting", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(adaptiveGroupTesting.defaultInput);
        const pseudo = adaptiveGroupTesting.pseudocode ?? [];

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
    });

    it("is deterministic", () => {
        const first = drain(adaptiveGroupTesting.defaultInput);
        const second = drain(adaptiveGroupTesting.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("identifies every defective subset exactly", () => {
        for (let n = 0; n <= 7; n += 1) {
            for (let mask = 0; mask < 1 << n; mask += 1) {
                const defective = Array.from({ length: n }, (_, index) => index).filter(
                    (index) => ((mask >> index) & 1) === 1,
                );
                const frames = drain({ n, defective });
                const meta = lastMeta(frames);
                const found = Array.isArray(meta.defectives) ? (meta.defectives as number[]) : [];
                expect([...found].sort((a, b) => a - b)).toEqual(defective);
            }
        }
    });
});
