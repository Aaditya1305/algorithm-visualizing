/**
 * birkhoff-von-neumann-decomposition.test.ts – Reconstruction property,
 * permutation validity, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./birkhoff-von-neumann-decomposition";

type Term = { columns: number[]; weight: number };

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

function termsOf(input: unknown): Term[] {
    return lastFrame(input).meta.decomposition as Term[];
}

function reconstruct(terms: Term[], n: number): number[][] {
    const out = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const term of terms) {
        for (let row = 0; row < n; row += 1) {
            const col = term.columns[row] as number;
            (out[row] as number[])[col] += term.weight;
        }
    }
    return out;
}

function expectDecomposes(matrix: number[][]): void {
    const terms = termsOf({ matrix });
    const n = matrix.length;
    expect(terms.length).toBeGreaterThan(0);
    expect(terms.reduce((sum, term) => sum + term.weight, 0)).toBeCloseTo(1, 9);
    for (const term of terms) {
        expect([...term.columns].sort((a, b) => a - b)).toEqual(
            Array.from({ length: n }, (_, i) => i),
        );
        expect(term.weight).toBeGreaterThan(0);
    }
    const rebuilt = reconstruct(terms, n);
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            expect(rebuilt[row]?.[col] ?? 0).toBeCloseTo(matrix[row]?.[col] ?? 0, 9);
        }
    }
}

describe("BirkhoffVonNeumann", () => {
    it("reconstructs the default doubly stochastic matrix", () => {
        expectDecomposes((mod.defaultInput as { matrix: number[][] }).matrix);
    });

    it("reconstructs other doubly stochastic matrices", () => {
        expectDecomposes([
            [0.5, 0.5],
            [0.5, 0.5],
        ]);
        expectDecomposes([
            [0.25, 0.25, 0.25, 0.25],
            [0.25, 0.25, 0.25, 0.25],
            [0.25, 0.25, 0.25, 0.25],
            [0.25, 0.25, 0.25, 0.25],
        ]);
        expectDecomposes([
            [0.5, 0.5, 0, 0],
            [0.5, 0, 0.5, 0],
            [0, 0.5, 0, 0.5],
            [0, 0, 0.5, 0.5],
        ]);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("matrix");
            expect(frame.entities).toHaveLength(9);
            expect(frame.edges).toHaveLength(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
