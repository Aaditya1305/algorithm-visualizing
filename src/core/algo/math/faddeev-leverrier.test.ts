import { describe, expect, it } from "vitest";
import mod from "./faddeev-leverrier";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function coefficients(input: unknown): number[] {
    const list = frames(input);
    const raw = list[list.length - 1]?.meta["coefficients"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function trace(a: Matrix): number {
    return a.reduce((sum, row, i) => sum + (row[i] ?? 0), 0);
}

function determinant(a: Matrix): number {
    if (a.length === 1) return a[0]?.[0] ?? 0;
    if (a.length === 2) return (a[0]?.[0] ?? 0) * (a[1]?.[1] ?? 0) - (a[0]?.[1] ?? 0) * (a[1]?.[0] ?? 0);
    let total = 0;
    for (let col = 0; col < a.length; col += 1) {
        const minor = a
            .slice(1)
            .map((row) => row.filter((_, j) => j !== col));
        total += (col % 2 === 0 ? 1 : -1) * (a[0]?.[col] ?? 0) * determinant(minor);
    }
    return total;
}

/** Evaluate p(A) = A^n + c1 A^(n-1) + ... + cn I and return its largest entry. */
function cayleyHamiltonResidual(a: Matrix, c: number[]): number {
    const n = a.length;
    let power: Matrix = a.map((row, i) => row.map((_, j) => (i === j ? 1 : 0)));
    let total: Matrix = c[n] === 0 ? power.map((row) => row.map(() => 0)) : power.map((row) => row.map((v) => v * (c[n] ?? 0)));
    for (let k = n - 1; k >= 0; k -= 1) {
        power = multiply(power, a);
        total = add(total, power.map((row) => row.map((v) => v * (c[k] ?? 0))));
    }
    let worst = 0;
    for (const row of total) for (const value of row) worst = Math.max(worst, Math.abs(value));
    return worst;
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

describe("Faddeev-LeVerrier Algorithm", () => {
    const cases: Matrix[] = [
        [[5]],
        [
            [1, 2],
            [3, 4],
        ],
        [
            [2, 1, 0],
            [0, 2, 1],
            [0, 0, 3],
        ],
        [
            [0, 1, 0],
            [0, 0, 1],
            [1, 1, 1],
        ],
    ];

    it("satisfies the trace, determinant, and Cayley-Hamilton checks", () => {
        for (const matrix of cases) {
            const c = coefficients({ matrix });
            const n = matrix.length;
            expect(c.length).toBe(n + 1);
            expect(c[0]).toBe(1);
            expect(c[1]).toBeCloseTo(-trace(matrix), 9);
            expect(c[n]).toBeCloseTo((n % 2 === 0 ? 1 : -1) * determinant(matrix), 9);
            expect(cayleyHamiltonResidual(matrix, c)).toBeLessThan(1e-7);
        }
    });

    it("finds the known polynomial of the default input", () => {
        const c = coefficients(mod.defaultInput);
        const expected = [1, -7, 16, -12];
        expected.forEach((value, i) => expect(c[i] ?? NaN).toBeCloseTo(value, 9));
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
