/** poly1305-mac.test.ts - Independent polynomial reference, tamper, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { poly1305Tag, poly1305Verify } from "./poly1305-mac";
import type { VisualFrame } from "@/types";

const PRIME = (1n << 130n) - 5n;
const MASK128 = (1n << 128n) - 1n;
const CLAMP = 0x0ffffffc0ffffffc0ffffffc0fffffffn;

function le(bytes: number[], offset: number, length: number): bigint {
    let value = 0n;
    for (let i = 0; i < length; i += 1) value += BigInt(bytes[offset + i] ?? 0) << BigInt(8 * i);
    return value;
}

/** Independent reference: evaluate the polynomial with explicit powers of r. */
function referenceTag(key: number[], message: number[]): number[] {
    const r = le(key, 0, 16) & CLAMP;
    const s = le(key, 16, 16);
    const blocks: bigint[] = [];
    for (let offset = 0; offset < message.length; offset += 16) {
        const length = Math.min(16, message.length - offset);
        blocks.push(le(message, offset, length) + (1n << BigInt(8 * length)));
    }
    let value = 0n;
    for (let i = 0; i < blocks.length; i += 1) {
        const power = blocks.length - i;
        let term = blocks[i] ?? 0n;
        for (let p = 0; p < power; p += 1) term = (term * r) % PRIME;
        value = (value + term) % PRIME;
    }
    const tag = (value + s) & MASK128;
    const out: number[] = [];
    for (let i = 0; i < 16; i += 1) out.push(Number((tag >> BigInt(8 * i)) & 0xffn));
    return out;
}

function randomBytes(seed: number, length: number): number[] {
    let state = seed >>> 0;
    return Array.from({ length }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state >>> 24) & 0xff;
    });
}

function checkFrames(frames: VisualFrame[], length: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities).toHaveLength(length);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(String(frame.meta["tag"])).toHaveLength(32);
    });
}

describe("Poly1305", () => {
    it("matches the explicit polynomial on many inputs", () => {
        for (let seed = 1; seed <= 25; seed += 1) {
            const key = randomBytes(seed, 32);
            const message = randomBytes(seed * 7 + 3, (seed * 5) % 48);
            expect(poly1305Tag(key, message)).toEqual(referenceTag(key, message));
        }
        expect(poly1305Tag(randomBytes(9, 32), [])).toEqual(randomBytes(9, 32).slice(16));
    });

    it("rejects any tampering and is deterministic", () => {
        const key = randomBytes(42, 32);
        const message = randomBytes(43, 40);
        const tag = poly1305Tag(key, message);
        expect(poly1305Tag(key, message)).toEqual(tag);
        expect(poly1305Verify(key, message, tag)).toBe(true);

        for (const index of [0, 7, 15, 16, 39]) {
            const changed = message.slice();
            changed[index] = (changed[index] ?? 0) ^ 1;
            expect(poly1305Verify(key, changed, tag)).toBe(false);
        }
        const changedKey = key.slice();
        changedKey[0] = (changedKey[0] ?? 0) ^ 1;
        expect(poly1305Verify(changedKey, message, tag)).toBe(false);
        const changedTag = tag.slice();
        changedTag[15] = (changedTag[15] ?? 0) ^ 1;
        expect(poly1305Verify(key, message, changedTag)).toBe(false);
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const input = mod.defaultInput as { message: number[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.message.length);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(input)]).toEqual(frames);
    });
});
