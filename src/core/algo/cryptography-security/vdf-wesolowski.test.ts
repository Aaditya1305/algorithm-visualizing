/**
 * vdf-wesolowski.test.ts - Independent squaring reference, proof rejection,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./vdf-wesolowski";
import type { VisualFrame } from "@/types";

interface Input {
    x: number;
    modulus: number;
    t: number;
}

/** Reference evaluation by plain repeated squaring. */
function evaluate(x: bigint, modulus: bigint, t: number): bigint {
    let y = x % modulus;
    for (let i = 0; i < t; i += 1) y = (y * y) % modulus;
    return y;
}

/** Reference modular exponentiation by square-and-multiply. */
function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let factor = base % modulus;
    let power = exponent;
    while (power > 0n) {
        if ((power & 1n) === 1n) result = (result * factor) % modulus;
        factor = (factor * factor) % modulus;
        power >>= 1n;
    }
    return result;
}

function finalMeta(input: Input) {
    const frames = [...mod.run(input)];
    return { frames, meta: frames[frames.length - 1]!.meta };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Wesolowski VDF", () => {
    it("computes the same output as plain repeated squaring", () => {
        const cases: Input[] = [
            { x: 3, modulus: 10403, t: 4 },
            { x: 2, modulus: 100003, t: 17 },
            { x: 7, modulus: 104729, t: 40 },
        ];
        for (const input of cases) {
            const { frames, meta } = finalMeta(input);
            checkFrames(frames);
            const expected = evaluate(BigInt(input.x), BigInt(input.modulus), input.t);
            expect(meta["y"]).toBe(expected.toString());
            expect(meta["verified"]).toBe(true);
        }
    });

    it("produces a proof that satisfies the verifier identity", () => {
        const { meta } = finalMeta({ x: 5, modulus: 10403, t: 12 });
        const y = BigInt(String(meta["y"]));
        const modulus = BigInt(String(meta["modulus"]));
        const challenge = BigInt(Number(meta["challenge"]));
        const r = BigInt(String(meta["r"]));
        const proof = BigInt(String(meta["proof"]));
        expect((modPow(proof, challenge, modulus) * modPow(5n, r, modulus)) % modulus).toBe(y);
    });

    it("rejects a tampered output or proof", () => {
        const { meta } = finalMeta({ x: 3, modulus: 10403, t: 8 });
        const modulus = BigInt(String(meta["modulus"]));
        const challenge = BigInt(Number(meta["challenge"]));
        const r = BigInt(String(meta["r"]));
        const y = BigInt(String(meta["y"]));
        const proof = BigInt(String(meta["proof"]));
        const badY = (y + 1n) % modulus;
        const badProof = (proof + 1n) % modulus;
        expect((modPow(proof, challenge, modulus) * modPow(3n, r, modulus)) % modulus).not.toBe(badY);
        expect((modPow(badProof, challenge, modulus) * modPow(3n, r, modulus)) % modulus).not.toBe(y);
    });

    it("is deterministic for the same input", () => {
        const input: Input = { x: 3, modulus: 10403, t: 10 };
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]!.meta).toEqual(first[first.length - 1]!.meta);
    });

    it("references every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
