/** filon-quadrature.test.ts - Simpson oracle, polynomial exactness, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { evaluatePolynomial, filonWeights } from "./filon-quadrature";
import type { VisualFrame } from "@/types";

/** Composite Simpson's rule, an oracle independent of the Filon weights. */
function simpson(fn: (x: number) => number, a: number, b: number, intervals: number): number {
    const n = intervals % 2 === 0 ? intervals : intervals + 1;
    const h = (b - a) / n;
    let sum = fn(a) + fn(b);
    for (let i = 1; i < n; i += 1) {
        const weight = i % 2 === 1 ? 4 : 2;
        sum += weight * fn(a + i * h);
    }
    return (sum * h) / 3;
}

function checkFrames(frames: VisualFrame[], panels: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(panels * 8);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Filon quadrature", () => {
    it("agrees with a fine Simpson oracle on smooth envelopes", () => {
        const cases = [
            { a: 0, b: 1, k: 8, panels: 4, coefficients: [1, 0, 1] },
            { a: -1, b: 2, k: 12, panels: 6, coefficients: [2, -1, 0.5, 0.25] },
            { a: 0, b: Math.PI, k: 5, panels: 5, coefficients: [1, 1] },
            { a: 0.5, b: 2.5, k: 20, panels: 8, coefficients: [0.1, 2, -0.3] },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames, testCase.panels);
            const meta = frames[frames.length - 1]?.meta;
            const f = (x: number): number => evaluatePolynomial(testCase.coefficients, x);
            const oracleCos = simpson(
                (x) => f(x) * Math.cos(testCase.k * x),
                testCase.a,
                testCase.b,
                40000,
            );
            const oracleSin = simpson(
                (x) => f(x) * Math.sin(testCase.k * x),
                testCase.a,
                testCase.b,
                40000,
            );
            expect(Math.abs(Number(meta?.["cosTotal"]) - oracleCos)).toBeLessThan(2e-3);
            expect(Math.abs(Number(meta?.["sinTotal"]) - oracleSin)).toBeLessThan(2e-3);
        }
    });

    it("reduces to Simpson at zero frequency and is exact for quadratics", () => {
        const coefficients = [3, -2, 0.75];
        const a = -0.5;
        const b = 1.5;
        const panels = 3;
        const frames = [...mod.run({ a, b, k: 0, panels, coefficients })];
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["cosTotal"])).toBeCloseTo(
            simpson((x) => evaluatePolynomial(coefficients, x), a, b, 2 * panels),
            10,
        );
        expect(Number(meta?.["sinTotal"])).toBeCloseTo(0, 10);
    });

    it("builds weights that reproduce the moments of a constant", () => {
        const nodes = [0.25, 0.5, 0.75];
        const k = 7;
        const weights = filonWeights(nodes, k);
        const sumCos = weights.cos.reduce((total, weight) => total + weight, 0);
        const sumSin = weights.sin.reduce((total, weight) => total + weight, 0);
        expect(sumCos).toBeCloseTo((Math.sin(k * 0.75) - Math.sin(k * 0.25)) / k, 10);
        expect(sumSin).toBeCloseTo((Math.cos(k * 0.25) - Math.cos(k * 0.75)) / k, 10);
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 4);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        const panelSum = frames
            .filter((frame) => frame.meta["phase"] === "accumulate")
            .reduce((total, frame) => total + Number(frame.meta["panelCos"]), 0);
        expect(panelSum).toBeCloseTo(Number(final?.["cosTotal"]), 10);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
