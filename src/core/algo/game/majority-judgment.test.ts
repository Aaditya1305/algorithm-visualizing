/** majority-judgment.test.ts - Median property, pairwise oracle, monotonicity, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { GRADE_LABELS, compareProfiles, meritProfile } from "./majority-judgment";
import type { VisualFrame } from "@/types";

/** Independent pairwise formulation: compare medians, strip one, repeat. */
function pairwiseCompare(a: number[], b: number[]): number {
    const left = [...a].sort((x, y) => x - y);
    const right = [...b].sort((x, y) => x - y);
    while (left.length > 0 && right.length > 0) {
        const ml = left[Math.floor((left.length - 1) / 2)] ?? 0;
        const mr = right[Math.floor((right.length - 1) / 2)] ?? 0;
        if (ml !== mr) return ml - mr;
        left.splice(Math.floor((left.length - 1) / 2), 1);
        right.splice(Math.floor((right.length - 1) / 2), 1);
    }
    return left.length - right.length;
}

/** A deterministic pseudo-random grade stream. */
function makeStream(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
}

function checkFrames(frames: VisualFrame[], candidates: number, cols: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(candidates * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Majority judgment", () => {
    it("records only genuine majority grades at every depth", () => {
        const next = makeStream(12345);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = 1 + (next() % 9);
            const grades = Array.from({ length }, () => next() % 5);
            const profile = meritProfile(grades);
            expect(profile).toHaveLength(grades.length);
            const remaining = [...grades].sort((a, b) => a - b);
            for (const median of profile) {
                const atLeast = remaining.filter((g) => g >= median).length;
                const atMost = remaining.filter((g) => g <= median).length;
                expect(atLeast).toBeGreaterThanOrEqual(Math.ceil(remaining.length / 2));
                expect(atMost).toBeGreaterThanOrEqual(Math.ceil(remaining.length / 2));
                expect(remaining).toContain(median);
                remaining.splice(remaining.indexOf(median), 1);
            }
        }
    });

    it("agrees with the pairwise majority oracle on ordering", () => {
        const next = makeStream(777);
        for (let trial = 0; trial < 40; trial += 1) {
            const m = 2 + (next() % 4);
            const ballots = Array.from({ length: 3 + (next() % 6) }, () =>
                Array.from({ length: m }, () => next() % 5),
            );
            const frames = [...mod.run({ ballots, candidates: m })];
            const final = frames[frames.length - 1]?.meta;
            const ranking = (final?.["ranking"] as number[] | undefined) ?? [];
            for (let i = 0; i < ranking.length; i += 1) {
                for (let j = i + 1; j < ranking.length; j += 1) {
                    const a = ranking[i] ?? 0;
                    const b = ranking[j] ?? 0;
                    const gradeA = ballots.map((ballot) => ballot[a] ?? 0);
                    const gradeB = ballots.map((ballot) => ballot[b] ?? 0);
                    expect(
                        compareProfiles(meritProfile(gradeA), meritProfile(gradeB)),
                    ).toBeLessThanOrEqual(0);
                    expect(pairwiseCompare(gradeA, gradeB)).toBeGreaterThanOrEqual(0);
                }
            }
        }
    });

    it("is monotone: raising one grade never hurts a candidate", () => {
        const next = makeStream(424242);
        for (let trial = 0; trial < 50; trial += 1) {
            const length = 3 + (next() % 6);
            const grades = Array.from({ length }, () => next() % 5);
            const other = Array.from({ length }, () => next() % 5);
            const before = pairwiseCompare(grades, other);
            const raised = [...grades];
            const position = next() % raised.length;
            raised[position] = Math.min(4, (raised[position] ?? 0) + 1);
            const after = pairwiseCompare(raised, other);
            expect(Math.sign(after)).toBeGreaterThanOrEqual(Math.sign(before));
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 3, 4);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["winners"]).toEqual([1]);
        expect(final?.["winningMedian"]).toBe(3);
        expect(GRADE_LABELS[3]).toBe("Good");
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
