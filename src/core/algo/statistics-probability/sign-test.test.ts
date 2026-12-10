/**
 * sign-test.test.ts - Exact enumeration of sign patterns, frame contract.
 */

import { describe, expect, it } from "vitest";
import mod from "./sign-test";
import type { VisualFrame } from "@/types";

type Pair = [number, number];

/** Exact two-sided p-value by enumerating every sign pattern. */
function bruteForce(positives: number, negatives: number): number {
    const n = positives + negatives;
    if (n === 0) {
        return 1;
    }
    const observed = Math.abs(Math.min(positives, negatives) - n / 2);
    let extreme = 0;
    const total = Math.pow(2, n);
    for (let mask = 0; mask < total; mask += 1) {
        let ones = 0;
        for (let bit = 0; bit < n; bit += 1) {
            if ((mask & (1 << bit)) !== 0) {
                ones += 1;
            }
        }
        if (Math.abs(ones - n / 2) >= observed - 1e-12) {
            extreme += 1;
        }
    }
    return extreme / total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Sign Test", () => {
    it("matches brute-force enumeration of every sign pattern", () => {
        const pairs = (mod.defaultInput as { pairs: Pair[] }).pairs;
        const frames = [...mod.run({ pairs })];
        checkFrames(frames);
        let positives = 0;
        let negatives = 0;
        let zeros = 0;
        for (const [before, after] of pairs) {
            if (after > before) {
                positives += 1;
            } else if (after < before) {
                negatives += 1;
            } else {
                zeros += 1;
            }
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["positives"]).toBe(positives);
        expect(final?.["negatives"]).toBe(negatives);
        expect(final?.["zeros"]).toBe(zeros);
        expect(final?.["n"]).toBe(positives + negatives);
        expect(Number(final?.["pValue"])).toBeCloseTo(bruteForce(positives, negatives), 12);
    });

    it("handles all-positive and all-tied samples", () => {
        const allPositive = [...mod.run({ pairs: [[1, 2], [3, 4], [5, 6]] as Pair[] })];
        const lastPositive = allPositive[allPositive.length - 1]?.meta;
        expect(lastPositive?.["negatives"]).toBe(0);
        expect(Number(lastPositive?.["pValue"])).toBeCloseTo(2 / 8, 12);
        const allTied = [...mod.run({ pairs: [[2, 2], [4, 4]] as Pair[] })];
        const lastTied = allTied[allTied.length - 1]?.meta;
        expect(lastTied?.["n"]).toBe(0);
        expect(lastTied?.["pValue"]).toBe(1);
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
