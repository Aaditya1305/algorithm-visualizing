/**
 * hoeffding-independence-test.test.ts - Brute-force rank oracle, symmetry, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./hoeffding-independence-test";
import type { VisualFrame } from "@/types";

type Point = [number, number];

function oracleRanks(values: number[]): number[] {
    const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value || a.index - b.index);
    const ranks = new Array<number>(values.length).fill(0);
    let start = 0;
    while (start < sorted.length) {
        let stop = start;
        while (stop + 1 < sorted.length && sorted[stop + 1]!.value === sorted[start]!.value) stop += 1;
        const mid = (start + stop) / 2 + 1;
        for (let k = start; k <= stop; k += 1) ranks[sorted[k]!.index] = mid;
        start = stop + 1;
    }
    return ranks;
}

function oracle(pairs: Point[]) {
    const rx = oracleRanks(pairs.map((p) => p[0]));
    const ry = oracleRanks(pairs.map((p) => p[1]));
    const q = pairs.map((_p, i) => {
        let below = 0;
        for (let j = 0; j < pairs.length; j += 1) {
            if (j !== i && rx[j]! < rx[i]! && ry[j]! < ry[i]!) below += 1;
        }
        return 1 + below;
    });
    let d1 = 0;
    let d2 = 0;
    let d3 = 0;
    for (let i = 0; i < pairs.length; i += 1) {
        d1 += (q[i]! - 1) * (q[i]! - 2);
        d2 += (rx[i]! - 1) * (rx[i]! - 2) * (ry[i]! - 1) * (ry[i]! - 2);
        d3 += (rx[i]! - 2) * (ry[i]! - 2) * (q[i]! - 1);
    }
    const n = pairs.length;
    const D =
        n < 5
            ? 0
            : (30 * ((n - 2) * (n - 3) * d1 + d2 - 2 * (n - 2) * d3)) /
              (n * (n - 1) * (n - 2) * (n - 3) * (n - 4));
    return { rx, ry, q, d1, d2, d3, D };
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
        expect(frame.meta["D"]).toBeTypeOf("number");
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Hoeffding's D", () => {
    it("matches a brute-force bivariate rank oracle at every point", () => {
        const pairs = (mod.defaultInput as { pairs: Point[] }).pairs;
        const frames = [...mod.run({ pairs })];
        checkFrames(frames);
        const expected = oracle(pairs);
        const final = frames[frames.length - 1]!;
        expect(final.meta["ranksX"]).toEqual(expected.rx);
        expect(final.meta["ranksY"]).toEqual(expected.ry);
        expect(final.meta["qValues"]).toEqual(expected.q);
        expect(Number(final.meta["D"])).toBeCloseTo(expected.D, 10);

        for (const frame of frames) {
            const current = Number(frame.meta["current"]);
            if (frame.codeLineNumber === 2 && current >= 0) {
                expect((frame.meta["qValues"] as number[])[current]).toBe(expected.q[current]);
            }
            if (frame.codeLineNumber === 3 && current >= 0) {
                let d1 = 0;
                let d2 = 0;
                let d3 = 0;
                for (let i = 0; i <= current; i += 1) {
                    d1 += (expected.q[i]! - 1) * (expected.q[i]! - 2);
                    d2 += (expected.rx[i]! - 1) * (expected.rx[i]! - 2) * (expected.ry[i]! - 1) * (expected.ry[i]! - 2);
                    d3 += (expected.rx[i]! - 2) * (expected.ry[i]! - 2) * (expected.q[i]! - 1);
                }
                expect(Number(frame.meta["d1"])).toBeCloseTo(d1, 10);
                expect(Number(frame.meta["d2"])).toBeCloseTo(d2, 10);
                expect(Number(frame.meta["d3"])).toBeCloseTo(d3, 10);
            }
        }
    });

    it("is symmetric in x and y and invariant under increasing transforms", () => {
        const pairs = (mod.defaultInput as { pairs: Point[] }).pairs;
        const swapped = pairs.map(([x, y]) => [y, x] as Point);
        const a = [...mod.run({ pairs })];
        const b = [...mod.run({ pairs: swapped })];
        expect(Number(a[a.length - 1]!.meta["D"])).toBeCloseTo(Number(b[b.length - 1]!.meta["D"]), 10);

        const transformed = pairs.map(([x, y]) => [x * 3 + 1, Math.exp(y)] as Point);
        const c = [...mod.run({ pairs: transformed })];
        expect(Number(a[a.length - 1]!.meta["D"])).toBeCloseTo(Number(c[c.length - 1]!.meta["D"]), 10);
    });

    it("grows with dependence and handles fewer than five points", () => {
        let state = 42;
        const random = () => {
            state = (Math.imul(1664525, state) + 1013904223) >>> 0;
            return state / 4294967296;
        };
        const independent: Point[] = Array.from({ length: 50 }, () => [random(), random()]);
        const dependent: Point[] = Array.from({ length: 50 }, (_v, i) => [i, i * i * 0.05]);
        const dIndependent = Number([...mod.run({ pairs: independent })].slice(-1)[0]!.meta["D"]);
        const dDependent = Number([...mod.run({ pairs: dependent })].slice(-1)[0]!.meta["D"]);
        expect(dDependent).toBeGreaterThan(dIndependent);

        const tiny = [...mod.run({ pairs: [[1, 2], [2, 1], [3, 3]] })];
        checkFrames(tiny);
        expect(Number(tiny[tiny.length - 1]!.meta["D"])).toBe(0);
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
