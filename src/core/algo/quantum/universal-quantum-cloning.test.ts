/**
 * universal-quantum-cloning.test.ts - Linear-map reference, fidelity bound, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./universal-quantum-cloning";
import type { VisualFrame } from "@/types";

const SQRT_23 = Math.sqrt(2 / 3);
const SQRT_16 = Math.sqrt(1 / 6);

function reference(alpha: number, beta: number): number[] {
    const zero = [SQRT_23, 0, 0, SQRT_16, 0, SQRT_16, 0, 0];
    const one = [0, 0, SQRT_16, 0, SQRT_16, 0, 0, SQRT_23];
    return zero.map((value, index) => alpha * value + beta * (one[index] ?? 0));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(8);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Universal Quantum Cloning", () => {
    it("matches the independent linear map for many input states", () => {
        for (const angle of [0, 0.3, 0.7, 1.1, 1.5708, 2.2, 3.0]) {
            const alpha = Math.cos(angle);
            const beta = Math.sin(angle);
            const frames = [...mod.run({ alpha, beta })];
            checkFrames(frames);
            const amplitudes = frames[frames.length - 1]?.meta["amplitudes"] as number[];
            const expected = reference(alpha, beta);
            amplitudes.forEach((value, i) => expect(value).toBeCloseTo(expected[i]!, 12));
            expect(amplitudes.reduce((total, a) => total + a * a, 0)).toBeCloseTo(1, 12);
        }
    });

    it("produces identical clones at the optimal fidelity", () => {
        for (const angle of [0.2, 0.9, 1.4, 2.5]) {
            const alpha = Math.cos(angle);
            const beta = Math.sin(angle);
            const meta = [...mod.run({ alpha, beta })].pop()?.meta;
            const rhoA = meta?.["rhoA"] as number[];
            const rhoB = meta?.["rhoB"] as number[];
            rhoA.forEach((value, i) => expect(value).toBeCloseTo(rhoB[i]!, 12));
            expect(meta?.["fidelityA"]).toBeCloseTo(5 / 6, 12);
            expect(meta?.["fidelityB"]).toBeCloseTo(5 / 6, 12);
            expect(rhoA[0]! + rhoA[3]!).toBeCloseTo(1, 12);
            expect(rhoA[0]! * rhoA[3]! - rhoA[1]! * rhoA[2]!).toBeGreaterThanOrEqual(-1e-12);
        }
    });

    it("falls back to a basis state for a degenerate input", () => {
        const meta = [...mod.run({ alpha: 0, beta: 0 })].pop()?.meta;
        expect(meta?.["alpha"]).toBe(1);
        expect(meta?.["beta"]).toBe(0);
        expect(meta?.["fidelityA"]).toBeCloseTo(5 / 6, 12);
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
        expect(count).toBe(9);
        expect(generator.next().done).toBe(true);
    });
});
