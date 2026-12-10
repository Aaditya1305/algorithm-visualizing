/**
 * cochran-armitage-trend-test.test.ts - Exact permutation variance and tail.
 */

import { describe, expect, it } from "vitest";
import mod from "./cochran-armitage-trend-test";
import type { VisualFrame } from "@/types";

interface Input {
    table: number[][];
    scores: number[];
}

function choose(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return result;
}

/** Enumerate every top row with the given margins and weight it by its exact probability. */
function enumerateStatistics(table: number[][], scores: number[]): Array<{ statistic: number; weight: number }> {
    const top = table[0] ?? [];
    const bottom = table[1] ?? [];
    const columns = scores.length;
    const columnTotals = scores.map((_score, index) => (top[index] ?? 0) + (bottom[index] ?? 0));
    const successTotal = top.reduce((acc, value) => acc + value, 0);
    const total = columnTotals.reduce((acc, value) => acc + value, 0);
    const expected = columnTotals.map((columnTotal) => (successTotal * columnTotal) / total);
    const denominator = choose(total, successTotal);
    const entries: Array<{ statistic: number; weight: number }> = [];
    const current = new Array<number>(columns).fill(0);
    const walk = (column: number, remaining: number): void => {
        if (column === columns - 1) {
            if (remaining < 0 || remaining > (columnTotals[column] ?? 0)) {
                return;
            }
            current[column] = remaining;
            let statistic = 0;
            let weight = 1;
            for (let index = 0; index < columns; index += 1) {
                statistic += (scores[index] ?? 0) * ((current[index] ?? 0) - (expected[index] ?? 0));
                weight *= choose(columnTotals[index] ?? 0, current[index] ?? 0);
            }
            entries.push({ statistic, weight: weight / denominator });
            return;
        }
        const rest = columnTotals.slice(column + 1).reduce((acc, value) => acc + value, 0);
        const lower = Math.max(0, remaining - rest);
        const upper = Math.min(columnTotals[column] ?? 0, remaining);
        for (let value = lower; value <= upper; value += 1) {
            current[column] = value;
            walk(column + 1, remaining - value);
        }
    };
    walk(0, successTotal);
    return entries;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Cochran-Armitage Trend Test", () => {
    it("matches the exact permutation mean and variance", () => {
        const input: Input = { table: [[1, 2, 3], [3, 2, 1]], scores: [0, 1, 2] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const statistics = enumerateStatistics(input.table, input.scores);
        const mean = statistics.reduce((acc, entry) => acc + entry.weight * entry.statistic, 0);
        const variance =
            statistics.reduce((acc, entry) => acc + entry.weight * entry.statistic * entry.statistic, 0) - mean * mean;
        expect(statistics.reduce((acc, entry) => acc + entry.weight, 0)).toBeCloseTo(1, 12);
        expect(mean).toBeCloseTo(0, 10);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["variance"])).toBeCloseTo(variance, 8);
        expect(Number(final?.["z"])).toBeCloseTo(Number(final?.["statistic"]) / Math.sqrt(variance), 8);
    });

    it("agrees with the exact two-sided permutation tail", () => {
        const input: Input = { table: [[1, 2, 3], [3, 2, 1]], scores: [0, 1, 2] };
        const frames = [...mod.run(input)];
        const statistics = enumerateStatistics(input.table, input.scores);
        const observed = Number(frames[frames.length - 1]?.meta["statistic"]);
        const exact = statistics
            .filter((entry) => Math.abs(entry.statistic) >= Math.abs(observed) - 1e-12)
            .reduce((acc, entry) => acc + entry.weight, 0);
        const approximate = Number(frames[frames.length - 1]?.meta["pValue"]);
        expect(approximate).toBeGreaterThan(0);
        expect(approximate).toBeLessThan(1);
        expect(Math.abs(approximate - exact)).toBeLessThan(0.15);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
