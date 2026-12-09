/**
 * knight-dialer.test.ts – Exhaustive walk enumeration cross-check, frame
 * shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./knight-dialer";

const NEIGHBORS: number[][] = [
    [4, 6],
    [6, 8],
    [7, 9],
    [4, 8],
    [0, 3, 9],
    [],
    [0, 1, 7],
    [2, 6],
    [1, 3],
    [2, 4],
];

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Enumerate every walk of the requested length on the keypad graph. */
function brute(digits: number): number {
    if (digits <= 0) {
        return 0;
    }
    let row = new Array<number>(10).fill(1);
    for (let s = 1; s < digits; s += 1) {
        const next = new Array<number>(10).fill(0);
        for (let d = 0; d < 10; d += 1) {
            for (const source of NEIGHBORS[d] as number[]) {
                next[d] = (next[d] ?? 0) + (row[source] ?? 0);
            }
        }
        row = next;
    }
    return row.reduce((sum, value) => sum + value, 0);
}

function finalAnswer(digits: number): number {
    const frames = collect({ digits });
    const last = frames[frames.length - 1];
    return Number(last?.meta["answer"]);
}

describe("KnightDialer", () => {
    it("matches exhaustive walk enumeration", () => {
        for (const digits of [0, 1, 2, 3, 4, 5]) {
            expect(finalAnswer(digits)).toBe(brute(digits));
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
