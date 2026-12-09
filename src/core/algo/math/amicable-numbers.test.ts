/** Correctness against trial division, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./amicable-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

function properDivisorSum(value: number): number {
    let sum = 0;
    for (let d = 1; d < value; d += 1) if (value % d === 0) sum += d;
    return sum;
}

function brute(limit: number): number[][] {
    const pairs: number[][] = [];
    for (let a = 2; a <= limit; a += 1) {
        const b = properDivisorSum(a);
        if (b > a && b <= limit && properDivisorSum(b) === a) pairs.push([a, b]);
    }
    return pairs;
}

function finalPairs(frames: VisualFrame[]): number[][] {
    return frames[frames.length - 1]!.meta["pairs"] as number[][];
}

describe("Amicable Numbers", () => {
    for (const limit of [1, 2, 10, 100, 300, 1300]) {
        it(`finds the same pairs as trial division up to ${limit}`, () => {
            const frames = [...mod.run({ limit })];
            checkFrames(frames);
            expect(finalPairs(frames)).toEqual(brute(limit));
        });
    }

    it("includes the classic pair 220 and 284", () => {
        const frames = [...mod.run({ limit: 300 })];
        expect(finalPairs(frames)).toContainEqual([220, 284]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
