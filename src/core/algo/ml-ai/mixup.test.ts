/**
 * mixup.test.ts - Convexity, label mixing, independent loss, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mixup";
import type { VisualFrame } from "@/types";

interface Input {
    featuresA: number[];
    featuresB: number[];
    labelA: number;
    labelB: number;
    alpha: number;
    seed: number;
}

const weights = [0.5, -1, 0.25];
const bias = 0.1;

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Mixup", () => {
    it("forms a convex combination of features and labels", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames);
        const lambda = Number(frames[2]?.meta["lambda"]);
        expect(lambda).toBeGreaterThanOrEqual(0);
        expect(lambda).toBeLessThanOrEqual(1);
        const mixed = frames[2]?.meta["mixed"] as number[];
        mixed.forEach((value, i) => {
            const low = Math.min(input.featuresA[i]!, input.featuresB[i]!);
            const high = Math.max(input.featuresA[i]!, input.featuresB[i]!);
            expect(value).toBeGreaterThanOrEqual(low - 1e-12);
            expect(value).toBeLessThanOrEqual(high + 1e-12);
            expect(value).toBeCloseTo(lambda * input.featuresA[i]! + (1 - lambda) * input.featuresB[i]!, 12);
        });
        expect(Number(frames[3]?.meta["mixedLabel"])).toBeCloseTo(
            lambda * input.labelA + (1 - lambda) * input.labelB,
            12,
        );
    });

    it("matches an independent soft-label cross-entropy", () => {
        const frames = framesOf(mod.defaultInput);
        checkFrames(frames);
        const mixed = frames[5]?.meta["mixed"] as number[];
        const mixedLabel = Number(frames[5]?.meta["mixedLabel"]);
        const score = mixed.reduce((sum, value, i) => sum + value * (weights[i] ?? 0), bias);
        const probability = sigmoid(score);
        const eps = 1e-12;
        const expected =
            -(mixedLabel * Math.log(Math.max(probability, eps)) +
              (1 - mixedLabel) * Math.log(Math.max(1 - probability, eps)));
        expect(Number(frames[5]?.meta["loss"])).toBeCloseTo(expected, 12);
    });

    it("is deterministic for a fixed seed", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
