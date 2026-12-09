/**
 * mood-median-test.test.ts - Independent contingency-table reference, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mood-median-test";
import type { VisualFrame } from "@/types";

interface Input {
    groups: number[][];
}

/** Direct computation of the pooled median and Pearson statistic. */
function reference(input: Input): { median: number; observed: number[][]; expected: number[][]; chiSquare: number; df: number } {
    const groups = input.groups.filter((group) => group.length > 0);
    const pooled = groups.flat().slice().sort((a, b) => a - b);
    const mid = Math.floor(pooled.length / 2);
    const median = pooled.length % 2 === 1
        ? (pooled[mid] ?? 0)
        : ((pooled[mid - 1] ?? 0) + (pooled[mid] ?? 0)) / 2;
    const observed = groups.map((group) => {
        const above = group.filter((value) => value > median).length;
        return [above, group.length - above];
    });
    const total = pooled.length;
    const rowTotals = observed.map((row) => (row[0] ?? 0) + (row[1] ?? 0));
    const colTotals = [0, 0];
    for (const row of observed) {
        colTotals[0] = (colTotals[0] ?? 0) + (row[0] ?? 0);
        colTotals[1] = (colTotals[1] ?? 0) + (row[1] ?? 0);
    }
    const expected = observed.map((_row, r) =>
        [0, 1].map((c) => ((rowTotals[r] ?? 0) * (colTotals[c] ?? 0)) / total),
    );
    let chiSquare = 0;
    observed.forEach((row, r) => {
        row.forEach((o, c) => {
            const e = expected[r]?.[c] ?? 0;
            if (e > 0) {
                chiSquare += ((o - e) * (o - e)) / e;
            }
        });
    });
    return { median, observed, expected, chiSquare, df: groups.length - 1 };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    const g = input.groups.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(g * 2);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(g);
        expect(frame.meta["cols"]).toBe(2);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("MoodMedianTest", () => {
    it("matches an independent contingency-table computation", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["median"])).toBeCloseTo(expected.median, 12);
        expect(final?.["observed"]).toEqual(expected.observed);
        expect(final?.["chiSquare"]).toBeCloseTo(expected.chiSquare, 9);
        expect(final?.["df"]).toBe(expected.df);
        const expectedFlat = (final?.["expected"] as number[][]).flat();
        const referenceFlat = expected.expected.flat();
        expectedFlat.forEach((value, index) => {
            expect(value).toBeCloseTo(referenceFlat[index] ?? 0, 9);
        });
    });

    it("keeps the chi-square statistic nonnegative and the table margins fixed", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["chiSquare"])).toBeGreaterThanOrEqual(0);
        const observed = final?.["observed"] as number[][];
        const total = observed.reduce((sum, row) => sum + (row[0] ?? 0) + (row[1] ?? 0), 0);
        expect(total).toBe(input.groups.flat().length);
    });

    it("handles a single group without dividing by zero", () => {
        const frames = [...mod.run({ groups: [[1, 2, 3, 4]] })];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["df"]).toBe(0);
        expect(Number.isFinite(Number(final?.["chiSquare"]))).toBe(true);
    });

    it("is deterministic for a fixed input", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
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
