/**
 * identity-based-encryption.test.ts - Reference round trips, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./identity-based-encryption";
import type { VisualFrame } from "@/types";

const P = 101;

function hashIdentity(text: string): number {
    let total = 0;
    for (const ch of text) total += ch.charCodeAt(0);
    return ((total % P) + P) % P || 1;
}

/** Independent reference for the toy protocol. */
function reference(identity: string, message: number, master: number, randomness: number) {
    const h = hashIdentity(identity);
    const d = (master * h) % P;
    const shared = (h * master * randomness) % P;
    const V = (message + shared) % P;
    const decryptShared = (d * randomness) % P;
    return { h, d, shared, V, decryptShared, recovered: ((V - decryptShared) % P + P) % P };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(10);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Identity-Based Encryption", () => {
    it("recovers the message for many deterministic parameter sets", () => {
        const identities = ["alice@example.com", "bob", "", "carol@sub.domain", "delta"];
        let seed = 7;
        const next = () => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed;
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const identity = identities[trial % identities.length]!;
            const message = next() % P;
            const master = 1 + (next() % (P - 1));
            const randomness = 1 + (next() % (P - 1));
            const frames = [...mod.run({ identity, message, master, randomness })];
            checkFrames(frames);
            const expected = reference(identity, message, master, randomness);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["recovered"]).toBe(expected.recovered);
            expect(final?.["ok"]).toBe(true);
            expect(expected.recovered).toBe(message);
            expect(frames[5]?.meta["shared"]).toBe(frames[7]?.meta["decryptShared"]);
        }
    });

    it("tracks the message instead of returning a fixed value", () => {
        const a = [...mod.run({ identity: "zeta", message: 10, master: 3, randomness: 4 })].pop()?.meta;
        const b = [...mod.run({ identity: "zeta", message: 11, master: 3, randomness: 4 })].pop()?.meta;
        expect(a?.["recovered"]).toBe(10);
        expect(b?.["recovered"]).toBe(11);
        expect(a?.["ciphertext"]).not.toBe(b?.["ciphertext"]);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].pop()?.meta;
        const second = [...mod.run(mod.defaultInput)].pop()?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(9);
        expect(generator.next().done).toBe(true);
    });
});
