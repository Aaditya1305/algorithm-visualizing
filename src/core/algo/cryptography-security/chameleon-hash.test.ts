/** chameleon-hash.test.ts - Collision property, reference digest, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./chameleon-hash";
import type { VisualFrame } from "@/types";

function powMod(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = base % modulus;
    let e = exponent;
    while (e > 0) {
        if (e & 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>>= 1;
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ChameleonHash", () => {
    const cases = [
        { p: 23, g: 2, x: 3, message: 4, target: 9 },
        { p: 29, g: 2, x: 5, message: 7, target: 1 },
        { p: 17, g: 3, x: 3, message: 2, target: 12 },
    ];

    it("matches an independent digest and keeps it after the collision", () => {
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const setup = frames[0]!.meta;
            const publicKey = Number(setup["publicKey"]);
            const nonce = Number(setup["nonce"]);
            expect(publicKey).toBe(powMod(input.g, input.x, input.p));
            const digest = (powMod(input.g, input.message, input.p) * powMod(publicKey, nonce, input.p)) % input.p;
            expect(Number(setup["digest"])).toBe(digest);
            const last = frames[frames.length - 1]!.meta;
            expect(last["collided"]).toBe(true);
            expect(Number(last["check"])).toBe(digest);
        }
    });

    it("solves the trapdoor congruence for the forged nonce", () => {
        for (const input of cases) {
            const frames = [...mod.run(input)];
            const forged = Number(frames[frames.length - 1]!.meta["nonce"]);
            const lhs = (((input.target + input.x * forged) % (input.p - 1)) + (input.p - 1)) % (input.p - 1);
            const rhs = (((input.message + input.x * Number(frames[0]!.meta["nonce"])) % (input.p - 1)) + (input.p - 1)) % (input.p - 1);
            expect(lhs).toBe(rhs);
        }
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
