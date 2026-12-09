/**
 * ugly-numbers.test.ts – Brute-force factor check, frame shape, termination,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./ugly-numbers";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** A number is ugly iff repeatedly dividing by 2, 3, 5 leaves 1. */
function isUgly(value: number): boolean {
    let n = value;
    for (const prime of [2, 3, 5]) {
        while (n % prime === 0) {
            n /= prime;
        }
    }
    return n === 1;
}

/** Enumerate the first `count` ugly numbers by scanning the integers. */
function brute(count: number): number[] {
    const result: number[] = [];
    for (let n = 1; result.length < count; n += 1) {
        if (isUgly(n)) {
            result.push(n);
        }
    }
    return result;
}

function finalSequence(count: number): number[] {
    const frames = collect({ count });
    const last = frames[frames.length - 1]!;
    return last.entities.map((entity) => Number(entity.value));
}

describe("UglyNumbers", () => {
    it("matches a brute-force scan of the integers", () => {
        for (const count of [1, 2, 5, 12, 20, 30]) {
            expect(finalSequence(count)).toEqual(brute(count));
        }
    });

    it("is strictly increasing with only factors 2, 3, and 5", () => {
        const sequence = finalSequence(25);
        for (let i = 1; i < sequence.length; i += 1) {
            expect(sequence[i]).toBeGreaterThan(sequence[i - 1] as number);
        }
        for (const value of sequence) {
            expect(isUgly(value)).toBe(true);
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
