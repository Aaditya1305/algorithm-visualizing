/** binary-golay-code.test.ts - Minimum distance, syndrome bijection, correction, frame shape. */

import { describe, expect, it } from "vitest";
import mod from "./binary-golay-code";
import type { VisualFrame } from "@/types";

const GENERATOR = 0b110001110101;
const N = 23;

function degree(value: number): number {
    let d = -1;
    let v = value;
    while (v > 0) {
        v >>>= 1;
        d += 1;
    }
    return d;
}

function polyMod(a: number, g: number): number {
    let r = a;
    const dg = degree(g);
    while (r > 0 && degree(r) >= dg) r ^= g << (degree(r) - dg);
    return r;
}

function polyMul(a: number, b: number): number {
    let result = 0;
    for (let i = 0; i <= degree(b); i += 1) {
        if (((b >> i) & 1) === 1) result ^= a << i;
    }
    return result;
}

function weight(value: number): number {
    let w = 0;
    let v = value;
    while (v > 0) {
        w += v & 1;
        v >>>= 1;
    }
    return w;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(23 + 12);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(23);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BinaryGolayCode", () => {
    it("has minimum distance seven", () => {
        let min = Infinity;
        for (let message = 1; message < 1 << 12; message += 1) {
            min = Math.min(min, weight(polyMul(message, GENERATOR)));
        }
        expect(min).toBe(7);
    });

    it("maps every weight-at-most-three error pattern to a distinct syndrome", () => {
        const syndromes = new Set<number>();
        const add = (mask: number) => syndromes.add(polyMod(mask, GENERATOR));
        add(0);
        for (let i = 0; i < N; i += 1) add(1 << i);
        for (let i = 0; i < N; i += 1) for (let j = i + 1; j < N; j += 1) add((1 << i) | (1 << j));
        for (let i = 0; i < N; i += 1)
            for (let j = i + 1; j < N; j += 1)
                for (let k = j + 1; k < N; k += 1) add((1 << i) | (1 << j) | (1 << k));
        expect(syndromes.size).toBe(2048);
    });

    it("recovers the message after any pattern of at most three errors", () => {
        const messages = [0b101101101011, 0b000000000001, 0b111111111111, 0b010101010101];
        const patterns: number[][] = [[], [0], [3, 10], [7, 11, 22], [0, 5, 17]];
        for (const message of messages) {
            for (const errors of patterns) {
                const frames = [...mod.run({ message, errors })];
                checkFrames(frames);
                const last = frames[frames.length - 1]!.meta;
                expect(last["recovered"]).toBe(message);
                expect(last["corrected"]).toBe(polyMul(message, GENERATOR));
            }
        }
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
