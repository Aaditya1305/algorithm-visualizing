/** ascon-aead.test.ts - Round-trip, tamper resistance, determinism, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { asconDecrypt, asconEncrypt } from "./ascon-aead";
import type { VisualFrame } from "@/types";

interface Case {
    key: number[];
    nonce: number[];
    ad: number[];
    plaintext: number[];
}

function randomBytes(seed: number, length: number): number[] {
    let state = seed >>> 0;
    return Array.from({ length }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state >>> 24) & 0xff;
    });
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThanOrEqual(5);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(5);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Ascon-128", () => {
    it("round-trips for many deterministic inputs", () => {
        const cases: Case[] = [
            { key: randomBytes(1, 16), nonce: randomBytes(2, 16), ad: [], plaintext: [] },
            { key: randomBytes(3, 16), nonce: randomBytes(4, 16), ad: [7], plaintext: [1] },
            { key: randomBytes(5, 16), nonce: randomBytes(6, 16), ad: randomBytes(7, 9), plaintext: randomBytes(8, 8) },
            { key: randomBytes(9, 16), nonce: randomBytes(10, 16), ad: randomBytes(11, 5), plaintext: randomBytes(12, 19) },
            { key: randomBytes(13, 16), nonce: randomBytes(14, 16), ad: [], plaintext: randomBytes(15, 31) },
        ];
        for (const item of cases) {
            const { ciphertext, tag } = asconEncrypt(item.key, item.nonce, item.ad, item.plaintext);
            expect(ciphertext.length).toBe(item.plaintext.length);
            expect(tag.length).toBe(16);
            expect(asconDecrypt(item.key, item.nonce, item.ad, ciphertext, tag)).toEqual(item.plaintext);
        }
    });

    it("is deterministic and rejects any tampering", () => {
        const key = randomBytes(21, 16);
        const nonce = randomBytes(22, 16);
        const ad = [1, 2, 3];
        const plaintext = [10, 20, 30, 40, 50, 60, 70, 80, 90];
        const first = asconEncrypt(key, nonce, ad, plaintext);
        const second = asconEncrypt(key, nonce, ad, plaintext);
        expect(first).toEqual(second);

        for (let i = 0; i < first.ciphertext.length; i += 1) {
            const changed = first.ciphertext.slice();
            changed[i] = (changed[i] ?? 0) ^ 1;
            expect(asconDecrypt(key, nonce, ad, changed, first.tag)).toBeNull();
        }
        const changedTag = first.tag.slice();
        changedTag[0] = (changedTag[0] ?? 0) ^ 1;
        expect(asconDecrypt(key, nonce, ad, first.ciphertext, changedTag)).toBeNull();
        expect(asconDecrypt(key, nonce, [9, 9, 9], first.ciphertext, first.tag)).toBeNull();
    });

    it("emits well-formed frames and terminates cleanly", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect((final?.["tag"] as number[]).length).toBe(16);
        expect((final?.["ciphertext"] as number[]).length).toBe(10);
        expect(final?.["verified"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
