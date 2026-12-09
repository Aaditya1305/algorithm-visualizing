/**
 * distance-correlation.test.ts - Brute-force reference, bounds, shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./distance-correlation";
import type { VisualFrame } from "@/types";

interface Input {
    x: number[];
    y: number[];
}

function reference(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    const dist = (values: number[]) =>
        Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => Math.abs((values[i] ?? 0) - (values[j] ?? 0))));
    const center = (m: number[][]) => {
        const row = m.map((r) => r.reduce((a, b) => a + b, 0) / n);
        const col = Array.from({ length: n }, (_, j) => m.reduce((a, r) => a + (r[j] ?? 0), 0) / n);
        const grand = row.reduce((a, b) => a + b, 0) / n;
        return m.map((r, i) => r.map((v, j) => v - (row[i] ?? 0) - (col[j] ?? 0) + grand));
    };
    const A = center(dist(x));
    const B = center(dist(y));
    const avg = (p: number[][], q: number[][]) => {
        let total = 0;
        for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) total += (p[i]?.[j] ?? 0) * (q[i]?.[j] ?? 0);
        return total / (n * n);
    };
    const dcov2 = avg(A, B);
    const dvarX = avg(A, A);
    const dvarY = avg(B, B);
    const denom = Math.sqrt(dvarX * dvarY);
    return denom > 1e-12 ? Math.sqrt(Math.max(0, dcov2) / denom) : 0;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(0);
    const n = Math.min(input.x.length, input.y.length);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Distance Correlation", () => {
    it("matches a brute-force reference on several pairs", () => {
        const cases: Input[] = [
            { x: [-2, -1, 0, 1, 2, 3], y: [4, 1, 0, 1, 4, 9] },
            { x: [1, 2, 3, 4, 5], y: [2, 4, 6, 8, 10] },
            { x: [1, 2, 3, 4, 5], y: [5, 1, 4, 2, 3] },
            { x: [0, 1, 0, 1, 0, 1], y: [1, 0, 1, 0, 1, 0] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input);
            const final = frames[frames.length - 1]!.meta;
            expect(Number(final["dcor"])).toBeCloseTo(reference(input.x, input.y), 10);
            expect(Number(final["dcor"])).toBeGreaterThanOrEqual(0);
            expect(Number(final["dcor"])).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("equals one for an exact linear relationship", () => {
        const input = { x: [1, 2, 3, 4, 5], y: [3, 5, 7, 9, 11] };
        const final = [...mod.run(input)].pop()!.meta;
        expect(Number(final["dcor"])).toBeCloseTo(1, 12);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
