/**
 * xxtea-cipher.test.ts - Round-trip oracle over many block lengths and keys,
 * frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./xxtea-cipher";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], words: number): void {
    expect(frames.length).toBeGreaterThan(words);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(words);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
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

function toBytes(words: number[]): number[] {
    const bytes: number[] = [];
    for (const word of words) {
        bytes.push(word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff);
    }
    return bytes;
}

function lastMeta(frames: VisualFrame[]): Record<string, unknown> {
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("XxteaCipher", () => {
    it("round-trips blocks of every supported length with varied keys", () => {
        const keys = [
            [0, 0, 0, 0],
            [0x01234567, 0x89abcdef, 0xfedcba98, 0x76543210],
            [1, 2, 3, 4],
        ];
        for (let n = 2; n <= 8; n += 1) {
            const words = Array.from({ length: n }, (_, i) => (i * 0x1f123bb5 + n * 7) >>> 0);
            for (const key of keys) {
                const frames = [...mod.run({ words, key })];
                checkFrames(frames, n);
                const meta = lastMeta(frames);
                expect(meta["matches"]).toBe(true);
                expect(meta["recovered"]).toEqual(toBytes(words));
                const rounds = 6 + Math.floor(52 / n);
                expect(meta["rounds"]).toBe(rounds);
            }
        }
    });

    it("changes the block during encryption", () => {
        const words = [1, 2, 3, 4];
        const frames = [...mod.run({ words })];
        const encryptFinish = frames.find(
            (frame) => frame.meta["phase"] === "encrypt" && frame.meta["round"] === Number(frame.meta["rounds"]),
        );
        const finalWords = encryptFinish?.meta["words"] as number[];
        expect(finalWords).not.toEqual(words);
    });

    it("recovers the leading bytes of a text message", () => {
        const text = "The quick brown fox";
        const frames = [...mod.run({ text })];
        const recovered = lastMeta(frames)["recovered"] as number[];
        const expected = Array.from(text, (character) => character.charCodeAt(0));
        expect(recovered.slice(0, expected.length)).toEqual(expected);
    });

    it("is deterministic across repeated runs", () => {
        const input = { words: [9, 8, 7, 6, 5], key: [3, 1, 4, 1] };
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
