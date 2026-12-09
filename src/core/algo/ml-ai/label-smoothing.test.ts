/**
 * label-smoothing.test.ts - Brute-force softmax, target, loss, and gradient
 * checks, the epsilon limits, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { labelSmoothing, softmax } from "./label-smoothing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const lineCount = mod.pseudocode?.length ?? 0;
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lineCount);
        usedLines.add(frame.codeLineNumber as number);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Label Smoothing", () => {
    const logits = [1.5, -0.5, 2.0, 0.25];
    const trueClass = 2;

    it("produces a valid softmax and target distribution", () => {
        const probs = softmax(logits);
        expect(probs.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
        const exps = logits.map((z) => Math.exp(z));
        const total = exps.reduce((a, b) => a + b, 0);
        exps.forEach((e, i) => expect(probs[i]).toBeCloseTo(e / total, 12));

        for (const epsilon of [0, 0.1, 0.5, 0.9]) {
            const result = labelSmoothing(logits, trueClass, epsilon);
            expect(result.targets.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
            result.targets.forEach((q) => expect(q).toBeGreaterThanOrEqual(0));
            if (epsilon > 0) result.targets.forEach((q) => expect(q).toBeGreaterThan(0));
        }
    });

    it("computes the loss and gradient by their definitions", () => {
        const epsilon = 0.2;
        const result = labelSmoothing(logits, trueClass, epsilon);
        const manualLoss = result.targets.reduce((acc, q, i) => acc - q * Math.log(result.probs[i]), 0);
        expect(result.loss).toBeCloseTo(manualLoss, 12);
        result.gradient.forEach((g, i) => expect(g).toBeCloseTo(result.probs[i] - result.targets[i], 12));
        expect(result.gradient.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 12);
    });

    it("recovers plain cross-entropy at epsilon zero and the uniform loss at epsilon one", () => {
        const plain = labelSmoothing(logits, trueClass, 0);
        expect(plain.loss).toBeCloseTo(-Math.log(plain.probs[trueClass]), 12);
        const uniform = labelSmoothing(logits, trueClass, 1);
        const k = logits.length;
        uniform.targets.forEach((q) => expect(q).toBeCloseTo(1 / k, 12));
        const meanLog = uniform.probs.reduce((acc, p) => acc - Math.log(p), 0) / k;
        expect(uniform.loss).toBeCloseTo(meanLog, 12);
    });

    it("renders valid frames, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(JSON.stringify(frames)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
