/** trivium-stream-cipher.test.ts - Round-trip, determinism, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { triviumKeystream } from "./trivium-stream-cipher";
import type { VisualFrame } from "@/types";

function randomBits(seed: number, length: number): number[] {
    let state = seed >>> 0;
    return Array.from({ length }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state >>> 28) & 1;
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Trivium stream cipher", () => {
    it("is deterministic and XOR round-trips every message", () => {
        for (let trial = 0; trial < 40; trial += 1) {
            const key = randomBits(trial + 1, 80);
            const iv = randomBits(trial + 101, 80);
            const length = 1 + (trial % 24);
            const message = randomBits(trial + 201, length);
            const first = triviumKeystream(key, iv, length);
            const second = triviumKeystream(key, iv, length);
            expect(first).toEqual(second);
            expect(first).toHaveLength(length);
            const ciphertext = message.map((bit, i) => bit ^ (first[i] ?? 0));
            const recovered = ciphertext.map((bit, i) => bit ^ (first[i] ?? 0));
            expect(recovered).toEqual(message);
        }
    });

    it("produces a different stream for a different key or IV", () => {
        const key = randomBits(7, 80);
        const iv = randomBits(9, 80);
        const base = triviumKeystream(key, iv, 32);
        const changedKey = key.slice();
        changedKey[0] = (changedKey[0] ?? 0) ^ 1;
        const changedIv = iv.slice();
        changedIv[5] = (changedIv[5] ?? 0) ^ 1;
        expect(triviumKeystream(changedKey, iv, 32)).not.toEqual(base);
        expect(triviumKeystream(key, changedIv, 32)).not.toEqual(base);
        expect(base.some((bit) => bit === 1)).toBe(true);
        expect(base.some((bit) => bit === 0)).toBe(true);
    });

    it("brute-forces every 8-bit message through the round trip", () => {
        const key = randomBits(33, 80);
        const iv = randomBits(44, 80);
        const stream = triviumKeystream(key, iv, 8);
        for (let value = 0; value < 256; value += 1) {
            const message = Array.from({ length: 8 }, (_, i) => (value >> i) & 1);
            const ciphertext = message.map((bit, i) => bit ^ (stream[i] ?? 0));
            expect(ciphertext.map((bit, i) => bit ^ (stream[i] ?? 0))).toEqual(message);
        }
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
