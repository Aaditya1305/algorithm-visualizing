/**
 * non-negative-matrix-factorization.test.ts - Independent reconstruction
 * check, monotone error, non-negativity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./non-negative-matrix-factorization";
import type { VisualFrame } from "@/types";

type Matrix = number[][];

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], m: number, n: number, r: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const ids = new Set<string>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("matrix");
        expect(frame.entities.length).toBe(m * n + m * r + r * n);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const entity of frame.entities) {
            expect(entity.state).not.toBe("error");
            ids.add(entity.id);
        }
    });
    expect(ids.size).toBe(m * n + m * r + r * n);
}

function frobenius(v: Matrix, w: Matrix, h: Matrix): number {
    let sum = 0;
    for (let i = 0; i < v.length; i += 1) {
        for (let j = 0; j < (v[i]?.length ?? 0); j += 1) {
            let approx = 0;
            for (let k = 0; k < (w[0]?.length ?? 0); k += 1) {
                approx += (w[i]?.[k] ?? 0) * (h[k]?.[j] ?? 0);
            }
            const diff = (v[i]?.[j] ?? 0) - approx;
            sum += diff * diff;
        }
    }
    return Math.sqrt(sum);
}

function allCodeLines(frames: VisualFrame[]): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

describe("NonNegativeMatrixFactorization", () => {
    it("covers every pseudocode line exactly within range", () => {
        const frames = framesOf(mod.defaultInput);
        expect(allCodeLines(frames)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("keeps factors non-negative and drives the error down", () => {
        const input = mod.defaultInput as { matrix: Matrix; rank: number };
        const frames = framesOf(input);
        checkFrames(frames, input.matrix.length, input.matrix[0]?.length ?? 0, input.rank);
        const last = frames.at(-1);
        const meta = last?.meta ?? {};
        const w = meta["W"] as Matrix;
        const h = meta["H"] as Matrix;
        const errors = meta["errors"] as number[];
        expect(w.length).toBe(input.matrix.length);
        expect(h.length).toBe(input.rank);
        for (const row of [...w, ...h]) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(0);
            }
        }
        for (let i = 1; i < errors.length; i += 1) {
            expect(errors[i]!).toBeLessThanOrEqual(errors[i - 1]! + 1e-9);
        }
        expect(errors.at(-1)!).toBeLessThan(errors[0]!);
        expect(Number(meta["error"])).toBeCloseTo(frobenius(input.matrix, w, h), 9);
    });

    it("is deterministic for the same seed and differs for another seed", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const otherSeed = framesOf({ ...(mod.defaultInput as object), seed: 99 });
        expect(JSON.stringify(otherSeed)).not.toBe(JSON.stringify(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
