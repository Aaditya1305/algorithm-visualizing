/** runs-test.test.ts - Brute-force run count, normal approximation, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { normalCdf, runsStatistics } from "./runs-test";
import type { VisualFrame } from "@/types";

interface Input {
    sequence: number[];
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Wald-Wolfowitz Runs Test", () => {
    it("counts runs and matches the closed-form moments", () => {
        for (const sequence of [
            [1, 1, 0, 1, 0, 0, 1],
            [0, 1, 0, 1, 0, 1],
            [1, 1, 1, 1],
            [1, 0, 0, 0, 1, 1, 0],
        ]) {
            const stats = runsStatistics(sequence);
            const n1 = sequence.filter((value) => value === 1).length;
            const n2 = sequence.length - n1;
            const runs = sequence.reduce(
                (count, value, index) => count + (index === 0 || value !== sequence[index - 1] ? 1 : 0),
                0,
            );
            expect(stats.n1).toBe(n1);
            expect(stats.n2).toBe(n2);
            expect(stats.runs).toBe(runs);
            expect(stats.expected).toBeCloseTo((2 * n1 * n2) / sequence.length + 1, 12);
            if (sequence.length > 1) {
                const variance =
                    (2 * n1 * n2 * (2 * n1 * n2 - sequence.length)) /
                    (sequence.length * sequence.length * (sequence.length - 1));
                expect(stats.variance).toBeCloseTo(variance, 12);
            }
        }
    });

    it("computes a symmetric two-sided p-value", () => {
        expect(normalCdf(0)).toBeCloseTo(0.5, 7);
        expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
        const stats = runsStatistics([1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0]);
        expect(stats.pValue).toBeGreaterThanOrEqual(0);
        expect(stats.pValue).toBeLessThanOrEqual(1);
        expect(stats.pValue).toBeCloseTo(2 * (1 - normalCdf(Math.abs(stats.z))), 12);
    });

    it("is deterministic and terminates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.sequence.length);
        const first = frames.map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
