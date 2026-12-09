/**
 * surreal-numbers.test.ts - Brute-force earliest-birthday oracle over many
 * intervals, hand-checked values, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./surreal-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], left: number, right: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(left + right + 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(left + right + 3);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Birthday of a dyadic rational: ceil(|x|) plus its power of two. */
function birthday(x: number): number {
    if (x === 0) return 0;
    let y = Math.abs(x);
    let k = 0;
    while (!Number.isInteger(y)) {
        y *= 2;
        k += 1;
    }
    return Math.ceil(Math.abs(x)) + k;
}

/** Independent oracle: enumerate dyadics and keep the earliest born. */
function bruteForce(lower: number, upper: number): { birthday: number; winners: number[] } {
    let best = Infinity;
    let winners: number[] = [];
    for (let k = 0; k <= 12; k += 1) {
        const denominator = 2 ** k;
        const lo = Math.ceil(lower * denominator);
        const hi = Math.floor(upper * denominator);
        for (let m = lo; m <= hi; m += 1) {
            const value = m / denominator;
            if (!(value > lower && value < upper)) continue;
            const b = birthday(value);
            if (b < best) {
                best = b;
                winners = [value];
            } else if (b === best && !winners.includes(value)) {
                winners.push(value);
            }
        }
    }
    return { birthday: best, winners };
}

function result(left: number[], right: number[]): number {
    const frames = [...mod.run({ left, right })];
    return Number(frames[frames.length - 1]!.meta["result"]);
}

describe("SurrealNumbers", () => {
    it("matches hand-checked simplest values", () => {
        const cases: Array<[number[], number[], number]> = [
            [[], [], 0],
            [[0], [], 1],
            [[], [0], -1],
            [[0], [1], 0.5],
            [[1], [2], 1.5],
            [[-1], [0], -0.5],
            [[0], [2], 1],
            [[-2], [0], -1],
            [[0.5], [1], 0.75],
            [[-3], [3], 0],
        ];
        for (const [left, right, expected] of cases) {
            const frames = [...mod.run({ left, right })];
            checkFrames(frames, left.length, right.length);
            expect(result(left, right)).toBeCloseTo(expected, 12);
        }
    });

    it("agrees with the earliest-birthday oracle on random intervals", () => {
        let state = 7;
        const rand = () => {
            state = (state * 1103515245 + 12345) & 0x7fffffff;
            return state / 0x7fffffff;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const a = Math.round((rand() * 8 - 4) * 8) / 8;
            const b = Math.round((rand() * 8 - 4) * 8) / 8;
            const lower = Math.min(a, b);
            const upper = Math.max(a, b);
            if (upper - lower < 0.125) continue;
            const oracle = bruteForce(lower, upper);
            expect(oracle.winners.length).toBe(1);
            const frames = [...mod.run({ left: [lower], right: [upper] })];
            checkFrames(frames, 1, 1);
            expect(result([lower], [upper])).toBeCloseTo(oracle.winners[0]!, 12);
        }
    });

    it("is deterministic across repeated runs", () => {
        const input = { left: [-1, 0], right: [1, 2] };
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
