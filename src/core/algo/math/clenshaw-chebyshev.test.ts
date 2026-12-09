/** Cross-check with direct Chebyshev evaluation, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./clenshaw-chebyshev";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

function chebyshev(k: number, x: number): number {
    if (k === 0) return 1;
    if (k === 1) return x;
    let previous = 1;
    let current = x;
    for (let i = 2; i <= k; i += 1) {
        const next = 2 * x * current - previous;
        previous = current;
        current = next;
    }
    return current;
}

function direct(coefficients: number[], x: number): number {
    return coefficients.reduce((sum, coefficient, k) => sum + coefficient * chebyshev(k, x), 0);
}

function finalValue(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]!.meta["value"]);
}

describe("Clenshaw Chebyshev Evaluation", () => {
    const cases: Array<{ coefficients: number[]; x: number }> = [
        { coefficients: [1, 2, 3, 4, 5], x: 0.5 },
        { coefficients: [7], x: -0.25 },
        { coefficients: [1, -2], x: 0.75 },
        { coefficients: [0, 0, 0, 9], x: -1 },
        { coefficients: [4, -1, 6, -2, 8, 0, 3], x: 1.5 },
        { coefficients: [2, 2, 2, 2, 2, 2, 2, 2], x: -1.25 },
        { coefficients: [], x: 0.1 },
    ];

    for (const input of cases) {
        it(`matches direct evaluation for ${JSON.stringify(input)}`, () => {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            expect(finalValue(frames)).toBeCloseTo(direct(input.coefficients, input.x), 9);
        });
    }

    it("agrees with direct evaluation on a sweep of x values", () => {
        const coefficients = [3, -1, 4, 1, -5, 9, 2];
        for (let x = -1.5; x <= 1.5; x += 0.25) {
            const frames = [...mod.run({ coefficients, x })];
            expect(finalValue(frames)).toBeCloseTo(direct(coefficients, x), 9);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
