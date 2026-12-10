/** verifiable-delay-function.test.ts - Sequential-squaring oracle, proof identity, frame shape. */

import { describe, expect, it } from "vitest";
import mod, {
    buildProof,
    deriveChallenge,
    evaluateVdf,
    powerOfTwoMod,
    verifyVdf,
} from "./verifiable-delay-function";
import type { VisualFrame } from "@/types";

const N = 10403;
const X = 2;

/** Independent evaluation: plain repeated squaring with a running product. */
function slowVdf(x: number, delay: number, modulus: number): number {
    let value = x % modulus;
    for (let i = 0; i < delay; i += 1) value = (value * value) % modulus;
    return value;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(36);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Wesolowski VDF", () => {
    it("matches the sequential squaring oracle", () => {
        for (const delay of [1, 2, 5, 16, 24]) {
            for (const x of [2, 3, 7, 1234]) {
                const { y, squares } = evaluateVdf(x, delay, N);
                expect(y).toBe(slowVdf(x, delay, N));
                expect(squares).toHaveLength(delay);
                expect(squares[squares.length - 1]).toBe(y);
            }
        }
    });

    it("accepts honest proofs and rejects every tampered component", () => {
        for (const delay of [1, 4, 8, 16]) {
            for (const x of [2, 3, 5]) {
                const { y } = evaluateVdf(x, delay, N);
                const challenge = deriveChallenge(x, y, delay, N);
                const { q, r, pi } = buildProof(x, delay, challenge, N);
                expect(q * challenge + r).toBe(Math.pow(2, delay));
                expect(r).toBe(powerOfTwoMod(delay, challenge));
                expect(verifyVdf(x, y, pi, challenge, delay, N)).toBe(true);
                expect(verifyVdf(x, (y * x) % N, pi, challenge, delay, N)).toBe(false);
                expect(verifyVdf(x, y, (pi * x) % N, challenge, delay, N)).toBe(false);
                expect(verifyVdf(x, y, pi, challenge, delay + 1, N)).toBe(false);
            }
        }
    });

    it("computes powers of two modulo m without overflow", () => {
        for (const m of [3, 7, 11, 31, 97]) {
            let expected = 1 % m;
            for (let delay = 0; delay < 40; delay += 1) {
                expect(powerOfTwoMod(delay, m)).toBe(expected);
                expected = (expected * 2) % m;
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
        expect(final?.["accepted"]).toBe(true);
        expect(final?.["y"]).toBe(slowVdf(X, 16, N));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
