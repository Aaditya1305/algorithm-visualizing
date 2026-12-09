/** magma-gost-block-cipher.test.ts - Round-trip, avalanche, determinism, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { decryptBlock, encryptBlock, expandKey } from "./magma-gost-block-cipher";
import type { VisualFrame } from "@/types";

function randomWords(seed: number, count: number): number[] {
    let state = seed >>> 0;
    return Array.from({ length: count }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    });
}

function popcount(value: number): number {
    let v = value >>> 0;
    let count = 0;
    while (v > 0) {
        count += v & 1;
        v >>>= 1;
    }
    return count;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(8);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(4);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Magma block cipher", () => {
    it("round-trips blocks for many keys and is deterministic", () => {
        for (let trial = 0; trial < 120; trial += 1) {
            const key = randomWords(trial + 1, 8);
            const roundKeys = expandKey(key);
            expect(roundKeys).toHaveLength(32);
            const left = randomWords(trial + 500, 1)[0] ?? 0;
            const right = randomWords(trial + 900, 1)[0] ?? 0;
            const cipher = encryptBlock(left, right, roundKeys);
            expect(encryptBlock(left, right, roundKeys)).toEqual(cipher);
            expect(decryptBlock(cipher[0], cipher[1], roundKeys)).toEqual([left, right]);
        }
    });

    it("diffuses a one-bit input change across the block", () => {
        const roundKeys = expandKey(randomWords(3, 8));
        const base = encryptBlock(0x12345678, 0x9abcdef0, roundKeys);
        const changed = encryptBlock(0x12345679, 0x9abcdef0, roundKeys);
        const differing = popcount(base[0] ^ changed[0]) + popcount(base[1] ^ changed[1]);
        expect(base).not.toEqual(changed);
        expect(differing).toBeGreaterThanOrEqual(8);
    });

    it("emits well-formed frames, references every pseudocode line, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["roundTrip"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
