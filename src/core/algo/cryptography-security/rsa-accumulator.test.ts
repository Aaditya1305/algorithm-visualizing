/**
 * rsa-accumulator.test.ts - Brute-force exponent reference, witness checks, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./rsa-accumulator";
import type { VisualFrame } from "@/types";

function pow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    for (let i = 0; i < exponent; i += 1) {
        result = (result * base) % modulus;
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.every((e) => typeof e.metadata["row"] === "number")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("RSA Accumulator", () => {
    it("builds the accumulator from the full product and verifies the witness", () => {
        const input = mod.defaultInput as { modulus: number; base: number; elements: number[]; witness: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const product = input.elements.reduce((a, b) => a * b, 1);
        const final = frames[frames.length - 1]?.meta;
        const expected = pow(input.base, product, input.modulus);
        expect(frames[input.elements.length + 1]?.meta["accumulator"]).toBe(expected);
        expect(final?.["check"]).toBe(true);
        expect(pow(Number(final?.["witness"]), input.witness, input.modulus)).toBe(
            Number(final?.["accumulator"]),
        );
    });

    it("keeps the accumulator equal to the base raised to the current product", () => {
        const cases: Array<{ elements: number[]; witness: number; remove: number }> = [
            { elements: [7, 11], witness: 11, remove: 7 },
            { elements: [7, 11, 17], witness: 11, remove: 7 },
            { elements: [11, 17], witness: 11, remove: 17 },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run({ modulus: 3233, base: 5, phi: 3120, ...testCase })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const product = Number(final?.["product"]);
            expect(Number(final?.["accumulator"])).toBe(pow(5, product, 3233));
            expect(final?.["check"]).toBe(true);
        }
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(10);
        expect(generator.next().done).toBe(true);
    });
});
