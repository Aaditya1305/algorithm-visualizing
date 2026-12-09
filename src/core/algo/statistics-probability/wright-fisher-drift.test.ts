/**
 * wright-fisher-drift.test.ts - Independent binomial reference, absorbing states, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wright-fisher-drift";
import type { VisualFrame } from "@/types";

interface Input {
    population: number;
    initialCount: number;
    generations: number;
    seed: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** Independent binomial draws with the same seeded uniform sequence. */
function reference(input: Input): number[] {
    const rng = makeRng(input.seed);
    const counts = [input.initialCount];
    for (let generation = 1; generation <= input.generations; generation += 1) {
        const p = (counts[generation - 1] ?? 0) / input.population;
        let next = 0;
        for (let i = 0; i < input.population; i += 1) {
            if (rng() < p) {
                next += 1;
            }
        }
        counts.push(next);
    }
    return counts;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const counts = frame.meta["counts"] as number[];
        expect(frame.entities.length).toBe(counts.length);
        for (const count of counts) {
            expect(count).toBeGreaterThanOrEqual(0);
            expect(count).toBeLessThanOrEqual(input.population);
        }
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("WrightFisherDrift", () => {
    it("matches an independent binomial path draw for draw", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["counts"]).toEqual(reference(input));
    });

    it("keeps the path inside the population and respects absorbing ends", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const counts = frames[frames.length - 1]?.meta["counts"] as number[];
        for (let i = 0; i < counts.length; i += 1) {
            const count = counts[i] ?? 0;
            if (i > 0) {
                const previous = counts[i - 1] ?? 0;
                if (previous === 0 || previous === input.population) {
                    expect(count).toBe(previous);
                }
            }
        }
    });

    it("reports frequencies that are exactly count over population", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const counts = final?.["counts"] as number[];
        const frequencies = final?.["frequencies"] as number[];
        counts.forEach((count, index) => {
            expect(frequencies[index]).toBeCloseTo(count / input.population, 12);
        });
    });

    it("is deterministic for a fixed seed", () => {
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
