/**
 * min-plus-convolution.test.ts – Naive convolution cross-check on random
 * convex and non-convex inputs, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./min-plus-convolution";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent quadratic reference. */
function naive(a: number[], b: number[]): number[] {
    const size = a.length + b.length - 1;
    const out = new Array<number>(size).fill(Infinity);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            out[i + j] = Math.min(out[i + j] as number, (a[i] as number) + (b[j] as number));
        }
    }
    return out;
}

/** Small deterministic generator so the test is reproducible. */
function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 2 ** 32;
    };
}

function convexSequence(length: number, rand: () => number): number[] {
    const values: number[] = [];
    let value = Math.floor(rand() * 5);
    let slope = Math.floor(rand() * 3);
    for (let i = 0; i < length; i += 1) {
        values.push(value);
        slope += Math.floor(rand() * 4);
        value += slope;
    }
    return values;
}

function finalValues(a: number[], b: number[]): number[] {
    const frames = collect({ a, b });
    return (frames[frames.length - 1]?.meta["values"] as number[]) ?? [];
}

describe("MinPlusConvolution", () => {
    it("matches the naive convolution on random convex inputs", () => {
        const rand = makeRandom(12345);
        for (let trial = 0; trial < 25; trial += 1) {
            const a = convexSequence(1 + Math.floor(rand() * 7), rand);
            const b = convexSequence(1 + Math.floor(rand() * 7), rand);
            expect(finalValues(a, b)).toEqual(naive(a, b));
        }
    });

    it("falls back to the naive scan for non-convex inputs", () => {
        const a = [0, 5, 1, 9];
        const b = [3, 0, 4];
        const frames = collect({ a, b });
        expect(frames[frames.length - 1]?.meta["strategy"]).toBe("naive");
        expect(finalValues(a, b)).toEqual(naive(a, b));
    });

    it("emits well-formed grid frames", () => {
        for (const frame of collect(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first).toEqual(second);
    });
});
