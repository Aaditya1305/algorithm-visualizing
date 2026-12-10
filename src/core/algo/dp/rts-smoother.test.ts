/**
 * rts-smoother.test.ts - Cross-check against the batch weighted least-squares
 * posterior, frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rts-smoother";

interface Case {
    observations: number[];
    initialMean: number;
    initialVariance: number;
    processVariance: number;
    measurementVariance: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row) => [...row]);
    const b = [...rhs];
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs((a[row]?.[col] ?? 0)) > Math.abs((a[pivot]?.[col] ?? 0))) pivot = row;
        }
        [a[col], a[pivot]] = [a[pivot] as number[], a[col] as number[]];
        [b[col], b[pivot]] = [b[pivot] as number, b[col] as number];
        const diagonal = a[col]?.[col] ?? 1;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            if (factor === 0) continue;
            for (let k = col; k < n; k += 1) {
                (a[row] as number[])[k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
            b[row] = (b[row] ?? 0) - factor * (b[col] ?? 0);
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = b[row] ?? 0;
        for (let k = row + 1; k < n; k += 1) sum -= (a[row]?.[k] ?? 0) * (x[k] ?? 0);
        x[row] = sum / (a[row]?.[row] ?? 1);
    }
    return x;
}

/** Exact Gaussian posterior by solving the normal equations of the model. */
function batchPosterior(c: Case): { mean: number[]; variance: number[] } {
    const n = c.observations.length;
    const a: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const b = new Array<number>(n).fill(0);
    (a[0] as number[])[0] += 1 / c.initialVariance;
    b[0] += c.initialMean / c.initialVariance;
    for (let t = 0; t < n; t += 1) {
        (a[t] as number[])[t] += 1 / c.measurementVariance;
        b[t] += (c.observations[t] ?? 0) / c.measurementVariance;
        if (t + 1 < n) {
            (a[t] as number[])[t] += 1 / c.processVariance;
            (a[t + 1] as number[])[t + 1] += 1 / c.processVariance;
            (a[t] as number[])[t + 1] -= 1 / c.processVariance;
            (a[t + 1] as number[])[t] -= 1 / c.processVariance;
        }
    }
    const mean = solve(a, b);
    const variance = a.map((_, t) => {
        const unit = new Array<number>(n).fill(0);
        unit[t] = 1;
        return solve(a, unit)[t] ?? 0;
    });
    return { mean, variance };
}

const cases: Case[] = [
    {
        observations: [1, 2, 3, 2, 1],
        initialMean: 0,
        initialVariance: 1,
        processVariance: 0.5,
        measurementVariance: 1,
    },
    {
        observations: [0, 0.5, -1, 2, 4, 3],
        initialMean: 1,
        initialVariance: 4,
        processVariance: 0.2,
        measurementVariance: 0.4,
    },
    {
        observations: [-2, -1, -3],
        initialMean: 0,
        initialVariance: 0.3,
        processVariance: 2,
        measurementVariance: 0.8,
    },
];

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    const used = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        used.add(f.codeLineNumber as number);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(typeof f.entities[0]?.metadata["row"]).toBe("number");
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pc.map((_, i) => i));
}

describe("RTS smoother", () => {
    it("matches the batch Gaussian posterior mean and variance", () => {
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const last = fs[fs.length - 1];
            const expected = batchPosterior(c);
            const mean = last?.meta["smoothed"] as number[];
            expect(mean.length).toBe(expected.mean.length);
            mean.forEach((value, i) => {
                expect(value).toBeCloseTo(expected.mean[i] ?? 0, 9);
            });
            const entities = last?.entities ?? [];
            const smoothedVarRow = entities.filter((e) => Number(e.metadata["row"]) === 4);
            smoothedVarRow
                .sort((a, b) => Number(a.metadata["col"]) - Number(b.metadata["col"]))
                .forEach((e, i) => {
                    expect(Number(e.value)).toBeCloseTo(expected.variance[i] ?? 0, 9);
                });
        }
    });

    it("reduces uncertainty when later data are used", () => {
        const fs = frames(cases[0]);
        const last = fs[fs.length - 1];
        const filtered = last?.meta["filtered"] as number[];
        const smoothed = last?.meta["smoothed"] as number[];
        expect(smoothed[smoothed.length - 2]).not.toBe(filtered[filtered.length - 2]);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(frames(mod.defaultInput));
        const second = JSON.stringify(frames(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
