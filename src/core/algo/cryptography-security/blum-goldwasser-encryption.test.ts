/** blum-goldwasser-encryption.test.ts - Independent BBS reference, round-trip, tamper, frames, termination. */

import { describe, expect, it } from "vitest";
import mod, { bgDecrypt, bgEncrypt, bgRecoverState } from "./blum-goldwasser-encryption";
import type { VisualFrame } from "@/types";

interface Case {
    bits: number[];
    p: number;
    q: number;
    seed: number;
}

/** Independent reference that squares a residue and keeps the parity. */
function reference(input: Case) {
    const n = input.p * input.q;
    let value = (input.seed * input.seed) % n;
    const stream: number[] = [];
    const cipher: number[] = [];
    for (const bit of input.bits) {
        value = (value * value) % n;
        const key = value % 2;
        stream.push(key);
        cipher.push(bit ^ key);
    }
    return { stream, cipher, finalState: value, n };
}

function checkFrames(frames: VisualFrame[], bitCount: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(bitCount * 3);
        expect(frame.edges).toEqual([]);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(bitCount);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Blum-Goldwasser Encryption", () => {
    it("matches an independent BBS reference and round-trips", () => {
        const cases: Case[] = [
            { bits: [1, 0, 1, 1, 0, 0, 1, 0, 1, 1], p: 11, q: 19, seed: 7 },
            { bits: [0], p: 7, q: 11, seed: 3 },
            { bits: [1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0], p: 19, q: 23, seed: 5 },
            { bits: [0, 1, 0, 1, 1, 0], p: 31, q: 43, seed: 9 },
        ];
        for (const item of cases) {
            const expected = reference(item);
            const { ciphertext, finalState, initialState } = bgEncrypt(item.bits, expected.n, item.seed);
            expect(ciphertext).toEqual(expected.cipher);
            expect(finalState).toBe(expected.finalState);
            expect(bgRecoverState(finalState, item.p, item.q, item.bits.length)).toBe(initialState);
            expect(bgDecrypt(ciphertext, finalState, item.p, item.q)).toEqual(item.bits);
        }
    });

    it("fails to recover the message when one ciphertext bit is flipped", () => {
        const item: Case = { bits: [1, 0, 0, 1, 1, 0, 1, 0], p: 11, q: 19, seed: 7 };
        const n = item.p * item.q;
        const { ciphertext, finalState } = bgEncrypt(item.bits, n, item.seed);
        const tampered = ciphertext.slice();
        tampered[3] = (tampered[3] ?? 0) ^ 1;
        expect(bgDecrypt(tampered, finalState, item.p, item.q)).not.toEqual(item.bits);
    });

    it("is deterministic across runs", () => {
        const input = mod.defaultInput as Case;
        const n = input.p * input.q;
        expect(bgEncrypt(input.bits, n, input.seed)).toEqual(bgEncrypt(input.bits, n, input.seed));
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("emits well-formed frames and terminates cleanly", () => {
        const input = mod.defaultInput as Case;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.bits.length);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["recovered"]).toEqual(input.bits);
        expect(final?.["finalState"]).toBe(reference(input).finalState);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
