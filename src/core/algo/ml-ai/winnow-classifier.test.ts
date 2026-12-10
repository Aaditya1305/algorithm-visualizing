/**
 * winnow-classifier.test.ts - Independent replay, mistake count, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./winnow-classifier";
import type { VisualFrame } from "@/types";

interface Example {
    features: number[];
    label: number;
}

interface Input {
    examples: Example[];
    alpha: number;
    beta: number;
    threshold: number;
}

/** Independent replay of the multiplicative update rule. */
function reference(input: Input): { weights: number[]; mistakes: number } {
    const dimensions = Math.max(...input.examples.map((example) => example.features.length));
    const weights = new Array<number>(dimensions).fill(1);
    let mistakes = 0;
    for (const example of input.examples) {
        let score = 0;
        example.features.forEach((value, index) => {
            if (value !== 0) {
                score += weights[index] ?? 0;
            }
        });
        const prediction = score >= input.threshold ? 1 : -1;
        if (prediction !== example.label) {
            mistakes += 1;
            const factor = example.label > 0 ? input.alpha : input.beta;
            example.features.forEach((value, index) => {
                if (value !== 0) {
                    weights[index] = (weights[index] ?? 0) * factor;
                }
            });
        }
    }
    return { weights, mistakes };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Winnow Classifier", () => {
    it("matches an independent replay of the multiplicative updates", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["mistakes"]).toBe(expected.mistakes);
        const weights = final?.["weights"] as number[];
        weights.forEach((weight, index) => {
            expect(weight).toBeCloseTo(expected.weights[index] ?? 0, 12);
            expect(weight).toBeGreaterThan(0);
        });
    });

    it("only updates active features on mistakes", () => {
        const input: Input = {
            examples: [
                { features: [1, 1, 0], label: 1 },
                { features: [0, 1, 1], label: -1 },
            ],
            alpha: 2,
            beta: 0.5,
            threshold: 2,
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const weights = final?.["weights"] as number[];
        expect(weights[0]).toBe(1);
        expect(weights[1]).toBe(0.5);
        expect(weights[2]).toBe(0.5);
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
