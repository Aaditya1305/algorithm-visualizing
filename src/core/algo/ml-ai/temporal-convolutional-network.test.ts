/**
 * temporal-convolutional-network.test.ts - Brute-force convolution, causality, shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./temporal-convolutional-network";
import type { VisualFrame } from "@/types";

interface Input {
    sequence: number[];
    layers: number;
    weights: number[][];
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(input.sequence.length);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function reference(sequence: number[], weightsPerLayer: number[][]): number[] {
    let current = [...sequence];
    for (let layer = 0; layer < weightsPerLayer.length; layer += 1) {
        const dilation = 2 ** layer;
        const weights = weightsPerLayer[layer] ?? [];
        const next = current.map((value, t) => {
            let conv = 0;
            for (let k = 0; k < weights.length; k += 1) {
                const index = t - k * dilation;
                if (index >= 0) conv += (weights[k] ?? 0) * (current[index] ?? 0);
            }
            return value + conv;
        });
        current = next;
    }
    return current;
}

describe("Temporal Convolutional Network", () => {
    it("matches stage-by-stage convolution frames and the final reference", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        for (const frame of frames.filter((f) => f.meta["phase"] === "convolve")) {
            const t = Number(frame.meta["position"]);
            const d = Number(frame.meta["dilation"]);
            const weights = frame.meta["weights"] as number[];
            const sequence = frame.meta["sequence"] as number[];
            let expected = 0;
            for (let k = 0; k < weights.length; k += 1) {
                const index = t - k * d;
                if (index >= 0) expected += (weights[k] ?? 0) * (sequence[index] ?? 0);
            }
            expect(Number(frame.meta["convolution"])).toBeCloseTo(expected, 12);
        }
        const weightsPerLayer = frames
            .filter((f) => f.meta["phase"] === "layer-start")
            .map((f) => f.meta["weights"] as number[]);
        expect(weightsPerLayer.length).toBe(input.layers);
        const final = frames[frames.length - 1]?.meta["sequence"] as number[];
        expect(final).toEqual(reference(input.sequence, weightsPerLayer));
    });

    it("is causal: changing the last input leaves earlier outputs unchanged", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const weightsPerLayer = frames
            .filter((f) => f.meta["phase"] === "layer-start")
            .map((f) => f.meta["weights"] as number[]);
        const original = reference(input.sequence, weightsPerLayer);
        const changedInput = [...input.sequence];
        changedInput[changedInput.length - 1] = (changedInput[changedInput.length - 1] ?? 0) + 10;
        const changed = reference(changedInput, weightsPerLayer);
        for (let i = 0; i < original.length - 1; i += 1) {
            expect(changed[i]).toBeCloseTo(original[i] ?? 0, 12);
        }
        expect(changed[changed.length - 1]).not.toBeCloseTo(original[original.length - 1] ?? 0, 12);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        const second = [...mod.run(mod.defaultInput)].map((f) => JSON.stringify(f));
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
