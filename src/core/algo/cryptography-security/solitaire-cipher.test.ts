/** solitaire-cipher.test.ts - Round-trip, brute force, determinism, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { solitaireDecrypt, solitaireEncrypt, solitaireStream } from "./solitaire-cipher";
import type { VisualFrame } from "@/types";

function shuffledDeck(seed: number): number[] {
    const deck = Array.from({ length: 54 }, (_, i) => i + 1);
    let state = seed >>> 0;
    for (let i = deck.length - 1; i > 0; i -= 1) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        const j = state % (i + 1);
        [deck[i], deck[j]] = [deck[j] ?? 0, deck[i] ?? 0];
    }
    return deck;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(54);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Solitaire card cipher", () => {
    it("round-trips messages for many decks and keeps the deck a permutation", () => {
        const messages = ["ATTACKATDAWN", "HELLO", "THEQUICKBROWNFOX", "Z", "MEETMEATMIDNIGHT"];
        for (let trial = 0; trial < 25; trial += 1) {
            const deck = shuffledDeck(trial + 1);
            for (const message of messages) {
                const { ciphertext, stream } = solitaireEncrypt(message, deck);
                expect(stream.every((value) => value >= 1 && value <= 26)).toBe(true);
                expect(solitaireDecrypt(ciphertext, deck)).toBe(message);
            }
            const { deck: finalDeck } = solitaireStream(deck, 20);
            expect([...finalDeck].sort((a, b) => a - b)).toEqual(Array.from({ length: 54 }, (_, i) => i + 1));
        }
    });

    it("is deterministic and matches a brute-force keystream replay", () => {
        const deck = shuffledDeck(99);
        const first = solitaireStream(deck, 30);
        const second = solitaireStream(deck, 30);
        expect(first.stream).toEqual(second.stream);
        expect(first.deck).toEqual(second.deck);
        const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const { ciphertext } = solitaireEncrypt(alphabet, deck);
        expect(solitaireDecrypt(ciphertext, deck)).toBe(alphabet);
        for (let offset = 0; offset < 26; offset += 1) {
            const letter = String.fromCharCode(65 + offset);
            expect(solitaireDecrypt(solitaireEncrypt(letter, deck).ciphertext, deck)).toBe(letter);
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
