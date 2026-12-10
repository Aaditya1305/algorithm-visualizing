/**
 * lqr-riccati-dp.test.ts - Independent batch quadratic-program solution,
 * frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lqr-riccati-dp";

interface Case {
    a: number;
    b: number;
    q: number;
    r: number;
    qf: number;
    horizon: number;
    initial: number;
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
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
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

/** Solve the same QP by eliminating the dynamics and solving the normal equations. */
function batchCost(c: Case): number {
    const T = c.horizon;
    const influence: number[][] = Array.from({ length: T + 1 }, () => new Array<number>(T).fill(0));
    for (let t = 1; t <= T; t += 1) {
        for (let s = 0; s < t; s += 1) {
            (influence[t] as number[])[s] = c.a ** (t - 1 - s) * c.b;
        }
    }
    const base = Array.from({ length: T + 1 }, (_, t) => c.a ** t * c.initial);
    const state = (u: number[], t: number): number =>
        (base[t] ?? 0) + influence[t]!.reduce((sum, d, s) => sum + d * (u[s] ?? 0), 0);
    const cost = (u: number[]): number => {
        let total = 0;
        for (let t = 0; t < T; t += 1) total += c.q * state(u, t) ** 2 + c.r * u[t]! ** 2;
        return total + c.qf * state(u, T) ** 2;
    };
    const hessian: number[][] = Array.from({ length: T }, () => new Array<number>(T).fill(0));
    const gradient = new Array<number>(T).fill(0);
    for (let s = 0; s < T; s += 1) {
        for (let t = 0; t < T; t += 1) {
            let h = s === t ? 2 * c.r : 0;
            for (let k = 0; k <= T; k += 1) {
                const weight = k === T ? c.qf : k < T ? c.q : 0;
                h += 2 * weight * (influence[k]?.[s] ?? 0) * (influence[k]?.[t] ?? 0);
            }
            (hessian[s] as number[])[t] = h;
        }
        let g = 0;
        for (let k = 0; k <= T; k += 1) {
            const weight = k === T ? c.qf : k < T ? c.q : 0;
            g += 2 * weight * (base[k] ?? 0) * (influence[k]?.[s] ?? 0);
        }
        gradient[s] = g;
    }
    const u = solve(hessian, gradient.map((g) => -g));
    return cost(u);
}

const cases: Case[] = [
    { a: 1, b: 1, q: 1, r: 1, qf: 1, horizon: 4, initial: 1 },
    { a: 1.2, b: 0.5, q: 2, r: 0.3, qf: 3, horizon: 5, initial: -2 },
    { a: 0.8, b: 2, q: 0.5, r: 2, qf: 0, horizon: 3, initial: 4 },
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

describe("LQR Riccati DP", () => {
    it("matches the batch quadratic program", () => {
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["totalIncludingFinal"])).toBeCloseTo(batchCost(c), 9);
        }
    });

    it("has a nonnegative cost-to-go at every stage", () => {
        const fs = frames(cases[0]);
        const last = fs[fs.length - 1];
        for (const value of last?.meta["costToGo"] as number[]) expect(value).toBeGreaterThanOrEqual(0);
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
