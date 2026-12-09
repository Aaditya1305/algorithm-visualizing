/**
 * conditional-random-field.test.ts - Brute-force enumeration over all label paths.
 */

import { describe, expect, it } from "vitest";
import mod from "./conditional-random-field";
import type { VisualFrame } from "@/types";

interface Input {
    observations: number[];
    transition: number[][];
    emissionWeight: number[];
}

function logSumExp(values: number[]): number {
    const max = Math.max(...values);
    return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

function reference(input: Input) {
    const T = input.observations.length;
    const scores: Array<{ path: number[]; score: number }> = [];
    for (let mask = 0; mask < 1 << T; mask += 1) {
        const path = Array.from({ length: T }, (_unused, t) => (mask >> t) & 1);
        let score = 0;
        for (let t = 0; t < T; t += 1) score += (input.observations[t] ?? 0) * (input.emissionWeight[path[t] ?? 0] ?? 0);
        for (let t = 1; t < T; t += 1) score += input.transition[path[t - 1] ?? 0]?.[path[t] ?? 0] ?? 0;
        scores.push({ path, score });
    }
    const max = Math.max(...scores.map((entry) => entry.score));
    const logZ = logSumExp(scores.map((entry) => entry.score));
    const marginals = Array.from({ length: T }, (_unused, t) =>
        Array.from({ length: 2 }, (_unused2, s) => {
            const matching = scores.filter((entry) => entry.path[t] === s).map((entry) => entry.score);
            return Math.exp(logSumExp(matching) - logZ);
        }),
    );
    const bestPaths = scores.filter((entry) => Math.abs(entry.score - max) < 1e-12).map((entry) => entry.path);
    return { logZ, marginals, max, bestPaths };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.entities.length % 2).toBe(0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Linear-chain CRF", () => {
    const input = mod.defaultInput as Input;

    it("matches brute-force partition and marginals", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["logZ"] as number).toBeCloseTo(expected.logZ, 10);
        const marginals = meta?.["marginals"] as number[][];
        marginals.forEach((row, t) => row.forEach((value, s) => expect(value).toBeCloseTo(expected.marginals[t]?.[s] ?? 0, 10)));
    });

    it("finds a brute-force optimal path", () => {
        const expected = reference(input);
        const meta = [...mod.run(input)].at(-1)?.meta;
        const bestPath = meta?.["bestPath"] as number[];
        const matches = expected.bestPaths.some((path) => path.every((state, t) => state === bestPath[t]));
        expect(matches).toBe(true);
        expect(meta?.["bestScore"] as number).toBeCloseTo(expected.max, 10);
    });

    it("produces normalized marginals", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        for (const row of meta?.["marginals"] as number[][]) {
            expect(row.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 10);
            expect(row.every((value) => value >= 0 && value <= 1)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
