/**
 * gimli-permutation.test.ts - Injectivity over sampled states, determinism,
 * frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./gimli-permutation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(12);
        for (const entity of frame.entities) {
            const value = Number(entity.value);
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
            expect(value).toBeLessThanOrEqual(0xffffffff);
        }
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** A tiny deterministic generator so sampled states are reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function finalState(state: number[]): string {
    const frames = [...mod.run({ state })];
    const last = frames[frames.length - 1]!;
    return (last.meta["state"] as number[]).join(",");
}

function randomState(rand: () => number): number[] {
    return Array.from({ length: 12 }, () => Math.floor(rand() * 0x100000000) >>> 0);
}

describe("GimliPermutation", () => {
    it("emits well-formed frames for the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
    });

    it("maps distinct sampled states to distinct outputs", () => {
        const rand = mulberry32(1234);
        const seen = new Set<string>();
        for (let trial = 0; trial < 60; trial += 1) {
            const output = finalState(randomState(rand));
            expect(seen.has(output)).toBe(false);
            seen.add(output);
        }
        expect(seen.size).toBe(60);
    });

    it("is sensitive to a single changed word", () => {
        const base = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
        const changed = [...base];
        changed[5] = (changed[5]! ^ 1) >>> 0;
        expect(finalState(base)).not.toBe(finalState(changed));
    });

    it("does not fix the all-zero state", () => {
        const output = finalState(Array(12).fill(0));
        expect(output).not.toBe(Array(12).fill(0).join(","));
    });

    it("is deterministic across repeated runs", () => {
        const input = { state: [7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29] };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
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
