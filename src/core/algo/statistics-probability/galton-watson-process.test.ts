/**
 * galton-watson-process.test.ts - Smallest fixed point, mean identity, frames.
 */

import { describe, expect, it } from "vitest";
import mod from "./galton-watson-process";
import type { VisualFrame } from "@/types";

interface Input {
    offspring: number[];
    generations: number;
    seed: number;
    maxPopulation: number;
}

function generating(pmf: number[], s: number): number {
    return pmf.reduce((acc, probability, k) => acc + probability * Math.pow(s, k), 0);
}

/** Smallest root of g(s) = s on [0, 1] by scanning then bisection. */
function smallestFixedPoint(pmf: number[]): number {
    let previous = 0;
    let previousGap = generating(pmf, 0) - 0;
    for (let i = 1; i <= 1000; i += 1) {
        const s = i / 1000;
        const gap = generating(pmf, s) - s;
        if (previousGap >= 0 && gap <= 0) {
            let lo = previous;
            let hi = s;
            for (let iteration = 0; iteration < 100; iteration += 1) {
                const mid = (lo + hi) / 2;
                if (generating(pmf, mid) - mid >= 0) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            return (lo + hi) / 2;
        }
        previous = s;
        previousGap = gap;
    }
    return 1;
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

describe("Galton-Watson Process", () => {
    it("converges to the smallest fixed point of the generating function", () => {
        const input = mod.defaultInput as Input;
        const mass = input.offspring.reduce((a, b) => a + b, 0);
        const pmf = input.offspring.map((value) => value / mass);
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const q = Number(frames[frames.length - 1]?.meta["extinctionProbability"]);
        const reference = smallestFixedPoint(pmf);
        expect(q).toBeCloseTo(reference, 6);
        expect(Math.abs(generating(pmf, q) - q)).toBeLessThan(1e-9);
        for (let s = 0.01; s < reference - 0.01; s += 0.01) {
            expect(generating(pmf, s) - s).toBeGreaterThan(-1e-9);
        }
    });

    it("tracks the expected population and the absorbing state", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const mass = input.offspring.reduce((a, b) => a + b, 0);
        const mean = input.offspring.reduce((acc, value, k) => acc + (value / mass) * k, 0);
        const final = frames[frames.length - 1]?.meta;
        const generation = Number(final?.["generation"]);
        expect(Number(final?.["expected"])).toBeCloseTo(Math.pow(mean, generation), 10);
        for (const frame of frames) {
            const populations = frame.entities
                .filter((entity) => entity.id.startsWith("generation-"))
                .map((entity) => Number(entity.value));
            if (typeof frame.meta["drawn"] === "number") {
                const drawnGeneration = Number(frame.meta["generation"]);
                expect(Number(frame.meta["drawn"])).toBe(populations[drawnGeneration - 1]);
            }
            const firstZero = populations.indexOf(0);
            if (firstZero >= 0) {
                expect(populations.slice(firstZero).every((value) => value === 0)).toBe(true);
            }
        }
    });

    it("is deterministic for a fixed seed and terminates", () => {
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
