/**
 * draper-quantum-adder.test.ts - Exhaustive modular addition, unitarity, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./draper-quantum-adder";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const probabilities = frame.meta["probabilities"] as number[];
        expect(probabilities.reduce((s, p) => s + p, 0)).toBeCloseTo(1, 9);
    });
}

describe("DraperQuantumAdder", () => {
    it("maps |a> to |(a+b) mod N> for every pair on two and three qubits", () => {
        for (const qubits of [2, 3]) {
            const N = 1 << qubits;
            for (let a = 0; a < N; a += 1) {
                for (let b = 0; b < N; b += 1) {
                    const frames = [...mod.run({ a, b, qubits })];
                    checkFrames(frames, N);
                    const probabilities = frames.at(-1)!.meta["probabilities"] as number[];
                    const expected = (a + b) % N;
                    expect(probabilities[expected]).toBeCloseTo(1, 9);
                    probabilities.forEach((p, i) => {
                        if (i !== expected) expect(p).toBeCloseTo(0, 9);
                    });
                }
            }
        }
    });

    it("has uniform magnitudes right after the Fourier transform", () => {
        const qubits = 3;
        const frames = [...mod.run({ a: 5, b: 2, qubits })];
        const qft = frames.find((f) => f.codeLineNumber === 1)!;
        const magnitudes = qft.meta["magnitudes"] as number[];
        for (const mag of magnitudes) expect(mag).toBeCloseTo(1 / Math.sqrt(1 << qubits), 12);
    });

    it("references every pseudocode line at the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
