/**
 * k-svd-dictionary-learning.test.ts - Brute-force sparse coding, error monotonicity.
 */

import { describe, expect, it } from "vitest";
import mod from "./k-svd-dictionary-learning";
import type { VisualFrame } from "@/types";

type Vector = number[];

function dot(a: Vector, b: Vector): number {
    return a.reduce((acc, value, index) => acc + value * (b[index] ?? 0), 0);
}

function reconstructionError(signals: Vector[], dictionary: Vector[][], codes: number[][]): number {
    let total = 0;
    signals.forEach((signal, index) => {
        for (let dimension = 0; dimension < signal.length; dimension += 1) {
            let fitted = 0;
            dictionary.forEach((atom, atomIndex) => {
                fitted += (codes[atomIndex]?.[index] ?? 0) * (atom[dimension] ?? 0);
            });
            const difference = (signal[dimension] ?? 0) - fitted;
            total += difference * difference;
        }
    });
    return total;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
}

describe("K-SVD Dictionary Learning", () => {
    it("matches brute-force one-sparse coding for every signal", () => {
        const input = mod.defaultInput as { signals: Vector[]; atoms: number; sparsity: number; iterations: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        let checked = 0;
        for (const frame of frames) {
            if (frame.meta["phase"] !== "least-squares") {
                continue;
            }
            const dictionary = frame.meta["dictionary"] as number[][];
            const codes = frame.meta["codes"] as number[][];
            const support = frame.meta["support"] as number[];
            const index = Number(frame.meta["signal"]);
            const signal = input.signals[index] ?? [];
            let best = 0;
            for (let atomIndex = 1; atomIndex < dictionary.length; atomIndex += 1) {
                if (Math.abs(dot(dictionary[atomIndex] ?? [], signal)) > Math.abs(dot(dictionary[best] ?? [], signal)) + 1e-12) {
                    best = atomIndex;
                }
            }
            expect(support[index]).toBe(best);
            expect(codes[best]?.[index] ?? 0).toBeCloseTo(dot(dictionary[best] ?? [], signal), 9);
            checked += 1;
        }
        expect(checked).toBeGreaterThan(0);
    });

    it("keeps atoms normalized and never increases the error between iterations", () => {
        const input = mod.defaultInput as { signals: Vector[]; atoms: number; sparsity: number; iterations: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const dictionary = final?.["dictionary"] as number[][];
        dictionary.forEach((atom) => {
            expect(Math.sqrt(dot(atom, atom))).toBeCloseTo(1, 9);
        });
        const checkpoints = frames.filter((frame) => frame.meta["phase"] === "iterate" || frame.meta["phase"] === "done");
        for (let index = 1; index < checkpoints.length; index += 1) {
            const previous = Number(checkpoints[index - 1]?.meta["error"]);
            const current = Number(checkpoints[index]?.meta["error"]);
            expect(current).toBeLessThanOrEqual(previous + 1e-9);
        }
        const codes = final?.["codes"] as number[][];
        expect(reconstructionError(input.signals, dictionary, codes)).toBeCloseTo(Number(final?.["error"]), 9);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
