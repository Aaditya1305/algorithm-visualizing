/**
 * good-turing-estimation.test.ts - Brute-force counts and frequencies, the
 * telescoping identity, frame shape, line coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod, { goodTuring } from "./good-turing-estimation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const lineCount = mod.pseudocode?.length ?? 0;
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lineCount);
        usedLines.add(frame.codeLineNumber as number);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Good-Turing Estimation", () => {
    const tokens = ["a", "a", "a", "b", "b", "c", "d", "d", "d", "e", "f", "f", "g"];

    it("matches a brute-force tally and frequency table", () => {
        const result = goodTuring(tokens);
        const manual: Record<string, number> = {};
        for (const t of tokens) manual[t] = (manual[t] ?? 0) + 1;
        expect(result.counts).toEqual(manual);
        expect(result.total).toBe(tokens.length);
        const distinct = Object.values(manual);
        for (let r = 1; r < result.frequencies.length; r += 1) {
            expect(result.frequencies[r]).toBe(distinct.filter((c) => c === r).length);
        }
        expect(result.unseenMass).toBeCloseTo((result.frequencies[1] ?? 0) / tokens.length, 12);
    });

    it("obeys the telescoping identity and the adjusted-count formula", () => {
        const result = goodTuring(tokens);
        const maxR = result.frequencies.length - 1;
        for (let r = 1; r <= maxR; r += 1) {
            const nr = result.frequencies[r] ?? 0;
            if (nr === 0) continue;
            const next = r + 1 <= maxR ? result.frequencies[r + 1] ?? 0 : 0;
            if (next > 0) {
                expect(result.adjusted[r]).toBeCloseTo(((r + 1) * next) / nr, 12);
                expect(nr * (result.adjusted[r] as number)).toBeCloseTo((r + 1) * next, 12);
            } else {
                expect(result.adjusted[r]).toBe(r);
            }
        }
        let adjustedSum = 0;
        for (let r = 1; r <= maxR; r += 1) adjustedSum += (result.frequencies[r] ?? 0) * (result.adjusted[r] ?? 0);
        const maxObserved = maxR;
        expect(adjustedSum).toBeCloseTo(
            tokens.length - (result.frequencies[1] ?? 0) + maxObserved * (result.frequencies[maxObserved] ?? 0),
            10,
        );
    });

    it("renormalizes seen mass to one minus the unseen mass", () => {
        const result = goodTuring(tokens);
        const seen = Object.values(result.renormalized).reduce((a, b) => a + b, 0);
        expect(seen).toBeCloseTo(1 - result.unseenMass, 10);
    });

    it("renders valid frames, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(JSON.stringify(frames)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
