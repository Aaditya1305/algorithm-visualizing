/**
 * krippendorff-alpha.test.ts - Brute-force coincidence oracle, invariance, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./krippendorff-alpha";
import type { VisualFrame } from "@/types";

type Ratings = Array<Array<number | null>>;

function oracle(ratings: Ratings): { alpha: number; coincidence: number[][]; doValue: number; deValue: number } {
    const values = [...new Set(ratings.flat().filter((value): value is number => value !== null))].sort((a, b) => a - b);
    const index = new Map(values.map((value, i) => [value, i]));
    const c = values.map(() => values.map(() => 0));
    for (const row of ratings) {
        const available = row.filter((value): value is number => value !== null);
        if (available.length < 2) continue;
        const weight = 1 / (available.length - 1);
        for (let i = 0; i < row.length; i += 1) {
            for (let j = 0; j < row.length; j += 1) {
                if (i === j) continue;
                const from = row[i];
                const to = row[j];
                if (from === null || from === undefined || to === null || to === undefined) continue;
                const ci = index.get(from)!;
                const cj = index.get(to)!;
                c[ci]![cj] = (c[ci]![cj] ?? 0) + weight;
            }
        }
    }
    const marg = c.map((row) => row.reduce((a, b) => a + b, 0));
    const n = marg.reduce((a, b) => a + b, 0);
    let doValue = 0;
    let cross = 0;
    for (let i = 0; i < c.length; i += 1) {
        for (let j = 0; j < c.length; j += 1) {
            if (i !== j) {
                doValue += c[i]![j]!;
                cross += marg[i]! * marg[j]!;
            }
        }
    }
    const deValue = n > 1 ? cross / (n - 1) : 0;
    return { alpha: deValue > 0 ? 1 - doValue / deValue : 1, coincidence: c, doValue, deValue };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["alpha"]).toBeTypeOf("number");
        expect(Number(frame.meta["alpha"])).toBeLessThanOrEqual(1 + 1e-12);
    });
    const used = new Set(frames.map((f) => f.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Krippendorff's Alpha", () => {
    it("matches a brute-force coincidence-matrix oracle", () => {
        const cases: Ratings[] = [
            (mod.defaultInput as { ratings: Ratings }).ratings,
            [
                [1, 1, 1],
                [2, 2, 2],
                [3, 3, 3],
            ],
            [
                [1, 2, null],
                [2, null, 2],
                [3, 3, 3],
                [1, 1, 2],
            ],
            [
                [5, 5],
                [5, 6],
                [6, 6],
                [7, null],
            ],
        ];
        for (const ratings of cases) {
            const frames = [...mod.run({ ratings })];
            checkFrames(frames);
            const final = frames[frames.length - 1]!;
            const expected = oracle(ratings);
            expect(Number(final.meta["alpha"])).toBeCloseTo(expected.alpha, 10);
            expect(Number(final.meta["observedDisagreement"])).toBeCloseTo(expected.doValue, 10);
            expect(Number(final.meta["expectedDisagreement"])).toBeCloseTo(expected.deValue, 10);
            const matrix = final.meta["coincidence"] as number[][];
            expected.coincidence.forEach((row, i) => row.forEach((value, j) => expect(matrix[i]![j]).toBeCloseTo(value, 10)));
        }
    });

    it("is one under perfect agreement and invariant to relabeling", () => {
        const perfect: Ratings = [
            [1, 1, 1],
            [2, 2, 2],
            [3, 3, 3],
        ];
        const perfectFrames = [...mod.run({ ratings: perfect })];
        checkFrames(perfectFrames);
        expect(Number(perfectFrames[perfectFrames.length - 1]!.meta["alpha"])).toBeCloseTo(1, 12);

        const base: Ratings = [
            [1, 2, 1],
            [2, 2, 3],
            [3, 1, null],
        ];
        const relabeled: Ratings = base.map((row) => row.map((value) => (value === null ? null : value * 10 + 5)));
        const a = [...mod.run({ ratings: base })];
        const b = [...mod.run({ ratings: relabeled })];
        expect(Number(a[a.length - 1]!.meta["alpha"])).toBeCloseTo(Number(b[b.length - 1]!.meta["alpha"]), 12);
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
