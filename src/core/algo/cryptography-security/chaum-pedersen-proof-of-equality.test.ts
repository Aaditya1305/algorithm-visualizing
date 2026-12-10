/** chaum-pedersen-proof-of-equality.test.ts - Completeness, extraction, soundness, frame shape. */

import { describe, expect, it } from "vitest";
import mod, {
    challenge,
    extractWitness,
    modPow,
    respond,
    verify,
} from "./chaum-pedersen-proof-of-equality";
import type { VisualFrame } from "@/types";

const P = 23;
const Q = 11;
const G = 2;
const H = 4;

/** Independent exponentiation by repeated multiplication. */
function slowPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    for (let i = 0; i < exponent; i += 1) result = (result * base) % modulus;
    return result;
}

function buildProof(
    x: number,
    k: number,
): { y1: number; y2: number; t1: number; t2: number; c: number; s: number } {
    const y1 = modPow(G, x, P);
    const y2 = modPow(H, x, P);
    const t1 = modPow(G, k, P);
    const t2 = modPow(H, k, P);
    const c = challenge([G, H, y1, y2, t1, t2], Q);
    return { y1, y2, t1, t2, c, s: respond(k, c, x, Q) };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(39);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Chaum-Pedersen proof of equal logarithms", () => {
    it("agrees with a brute-force exponentiation oracle", () => {
        for (let base = 1; base < P; base += 1) {
            for (let exponent = 0; exponent <= Q; exponent += 1) {
                expect(modPow(base, exponent, P)).toBe(slowPow(base, exponent, P));
            }
        }
    });

    it("is complete for every witness and nonce", () => {
        for (let x = 0; x < Q; x += 1) {
            for (let k = 0; k < Q; k += 1) {
                const proof = buildProof(x, k);
                expect(verify({ g: G, h: H, y1: proof.y1, y2: proof.y2, p: P, q: Q }, proof)).toBe(
                    true,
                );
            }
        }
    });

    it("extracts the witness from two accepting transcripts", () => {
        for (let x = 0; x < Q; x += 1) {
            const k = 4;
            const c1 = 2;
            const c2 = 9;
            const s1 = respond(k, c1, x, Q);
            const s2 = respond(k, c2, x, Q);
            expect(extractWitness(s1, s2, c1, c2, Q)).toBe(x);
            expect(extractWitness(s2, s1, c2, c1, Q)).toBe(x);
        }
    });

    it("rejects a false statement and a tampered response", () => {
        const proof = buildProof(3, 7);
        expect(verify({ g: G, h: H, y1: proof.y1, y2: modPow(H, 4, P), p: P, q: Q }, proof)).toBe(
            false,
        );
        expect(
            verify(
                { g: G, h: H, y1: proof.y1, y2: proof.y2, p: P, q: Q },
                { ...proof, s: (proof.s + 1) % Q },
            ),
        ).toBe(false);
        expect(
            verify(
                { g: G, h: H, y1: proof.y1, y2: proof.y2, p: P, q: Q },
                { ...proof, t1: (proof.t1 + 1) % P },
            ),
        ).toBe(false);
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["accepted"]).toBe(true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);

        const zero = [...mod.run({ x: 0, k: 0, p: 23, q: 11, g: 2 })];
        expect(zero[zero.length - 1]?.meta["accepted"]).toBe(true);
    });
});
