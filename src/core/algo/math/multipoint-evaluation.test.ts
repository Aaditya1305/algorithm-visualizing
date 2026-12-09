import { describe, expect, it } from "vitest";
import mod from "./multipoint-evaluation";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function values(input: unknown): number[] {
    const list = frames(input);
    const raw = list[list.length - 1]?.meta["values"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

/** Direct Horner evaluation. */
function horner(coefficients: number[], x: number): number {
    let result = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) result = result * x + (coefficients[i] ?? 0);
    return result;
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Multipoint Evaluation", () => {
    it("matches Horner evaluation on random small inputs", () => {
        let seed = 424242;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) % 2147483648;
            return seed;
        };
        for (let trial = 0; trial < 60; trial += 1) {
            const degree = next() % 5;
            const coefficients = Array.from({ length: degree + 1 }, () => (next() % 21) - 10);
            const pointCount = 1 + (next() % 7);
            const points = Array.from({ length: pointCount }, () => ((next() % 21) - 10) / 2);
            const actual = values({ coefficients, points });
            expect(actual.length).toBe(points.length);
            points.forEach((x, i) => {
                expect(actual[i] ?? NaN).toBeCloseTo(horner(coefficients, x), 6);
            });
        }
    });

    it("solves the default input", () => {
        const actual = values(mod.defaultInput);
        const expected = [2, 4, 8, 14];
        expected.forEach((value, i) => expect(actual[i] ?? NaN).toBeCloseTo(value, 9));
    });

    it("handles repeated points, a constant polynomial, and no points", () => {
        const repeated = values({ coefficients: [5], points: [1, 1, 2] });
        [5, 5, 5].forEach((value, i) => expect(repeated[i] ?? NaN).toBeCloseTo(value, 9));
        const constant = values({ coefficients: [7, 0, 0], points: [-2, 0, 3] });
        [7, 7, 7].forEach((value, i) => expect(constant[i] ?? NaN).toBeCloseTo(value, 9));
        expect(values({ coefficients: [1, 2], points: [] })).toEqual([]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
