/**
 * bayes-factor.test.ts - Numerical-integration oracle, sequential product, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./bayes-factor";
import type { VisualFrame } from "@/types";

interface Input {
    outcomes: number[];
    priorA: number;
    priorB: number;
    gridPoints: number;
}

/** Numerical Beta-function ratio; independent of the module's log-gamma code. */
function numericBayesFactor(outcomes: number[], a: number, b: number): number {
    const successes = outcomes.filter((value) => value === 1).length;
    const failures = outcomes.length - successes;
    const steps = 200000;
    let numerator = 0;
    let denominator = 0;
    // The substitution theta = sin(phi)^2 removes endpoint singularities.
    const dPhi = (Math.PI / 2) / steps;
    for (let i = 0; i < steps; i += 1) {
        const phi = (i + 0.5) * dPhi;
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);
        denominator += 2 * sinPhi ** (2 * a - 1) * cosPhi ** (2 * b - 1) * dPhi;
        numerator += 2 * sinPhi ** (2 * (a + successes) - 1) * cosPhi ** (2 * (b + failures) - 1) * dPhi;
    }
    return numerator / denominator / 0.5 ** outcomes.length;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number.isFinite(Number(frame.meta["bayesFactor"]))).toBe(true);
        for (const entity of frame.entities) {
            expect(Number.isFinite(entity.y)).toBe(true);
            expect(entity.y).toBeGreaterThanOrEqual(0);
        }
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Bayes Factor", () => {
    it("matches a numerical-integration oracle on several data sets and priors", () => {
        const cases: Array<{ outcomes: number[]; a: number; b: number }> = [
            { outcomes: [1, 1, 0, 1, 0, 0, 1, 1], a: 1, b: 1 },
            { outcomes: [1, 1, 1, 1, 1], a: 1, b: 1 },
            { outcomes: [0, 0, 1, 0, 0, 0], a: 2, b: 3 },
            { outcomes: [1, 0, 1, 1, 0], a: 0.5, b: 0.5 },
        ];
        for (const c of cases) {
            const frames = [...mod.run({ outcomes: c.outcomes, priorA: c.a, priorB: c.b, gridPoints: 24 })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            const expected = numericBayesFactor(c.outcomes, c.a, c.b);
            expect(Number(final.meta["bayesFactor"])).toBeCloseTo(expected, 4);
            expect(Number(final.meta["posteriorMean"])).toBeCloseTo(
                (c.a + c.outcomes.filter((v) => v === 1).length) / (c.a + c.b + c.outcomes.length),
                10,
            );
        }
    });

    it("equals the product of its sequential predictive ratios", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        let product = 1;
        for (const frame of frames.filter((f) => f.codeLineNumber === 2)) {
            product *= Number(frame.meta["predictiveAlternative"]) / 0.5;
        }
        expect(product).toBeCloseTo(Number(frames[frames.length - 1]!.meta["bayesFactor"]), 10);
        expect(Number(frames[frames.length - 1]!.meta["logBayesFactor"])).toBeCloseTo(Math.log(product), 10);
    });

    it("is deterministic and terminates cleanly", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        const b = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f.meta));
        expect(a).toEqual(b);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
