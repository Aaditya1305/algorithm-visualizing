/** bacon-cipher.test.ts - Brute-force codebook, round trip, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { BACON_ALPHABET, baconDecode, baconEncode, baconPattern, normalizeBacon } from "./bacon-cipher";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities).toHaveLength(String(frame.meta["bits"]).length);
        expect(frame.entities.every((entity) => entity.type === "character")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Bacon's cipher", () => {
    it("assigns every alphabet letter the binary pattern of its index", () => {
        expect(BACON_ALPHABET).toHaveLength(24);
        const seen = new Set<string>();
        for (let index = 0; index < BACON_ALPHABET.length; index += 1) {
            const pattern = baconPattern(index);
            expect(pattern).toHaveLength(5);
            expect(pattern).toMatch(/^[ab]{5}$/);
            expect(seen.has(pattern)).toBe(false);
            seen.add(pattern);
        }
    });

    it("round-trips many texts through a brute-force codebook", () => {
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 0123456789!?";
        let seed = 987654321;
        const next = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            let text = "";
            const length = 1 + Math.floor(next() * 24);
            for (let i = 0; i < length; i += 1) text += alphabet[Math.floor(next() * alphabet.length)];
            const normalized = normalizeBacon(text);
            const bits = baconEncode(text);
            expect(bits).toHaveLength(normalized.length * 5);
            expect(baconDecode(bits)).toBe(normalized);
            for (let i = 0; i < normalized.length; i += 1) {
                const expectedIndex = BACON_ALPHABET.indexOf(normalized[i] ?? "A");
                expect(bits.slice(i * 5, i * 5 + 5)).toBe(baconPattern(expectedIndex));
            }
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["encoded"]).toBe(baconEncode("JIVE"));
        expect(final?.["decoded"]).toBe(baconDecode(String(final?.["encoded"])));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
