/**
 * restricted-boltzmann-machine.test.ts - Independent CD-1 reference, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./restricted-boltzmann-machine";
import type { VisualFrame } from "@/types";

interface Input {
    data: number[][];
    hidden: number;
    epochs: number;
    lr: number;
    seed: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function initWeight(i: number, j: number): number {
    return (((i * 7 + j * 3 + 1) % 11) - 5) / 50;
}

/** Independent one-step contrastive divergence with the same seeded draws. */
function reference(input: Input): { w: number[]; a: number[]; b: number[] } {
    const data = input.data.map((row) => row.map((value) => (value >= 0.5 ? 1 : 0)));
    const V = data[0]?.length ?? 1;
    const H = input.hidden;
    const w: number[][] = Array.from({ length: V }, (_unused, i) => Array.from({ length: H }, (_v, j) => initWeight(i, j)));
    const a = new Array(V).fill(0) as number[];
    const b = new Array(H).fill(0) as number[];
    const rng = makeRng(input.seed);
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (const v of data) {
            const h: number[] = [];
            for (let j = 0; j < H; j += 1) {
                let z = b[j] ?? 0;
                for (let i = 0; i < V; i += 1) {
                    z += (v[i] ?? 0) * (w[i]?.[j] ?? 0);
                }
                h.push(rng() < sigmoid(z) ? 1 : 0);
            }
            const v2: number[] = [];
            for (let i = 0; i < V; i += 1) {
                let z = a[i] ?? 0;
                for (let j = 0; j < H; j += 1) {
                    z += (h[j] ?? 0) * (w[i]?.[j] ?? 0);
                }
                v2.push(rng() < sigmoid(z) ? 1 : 0);
            }
            const h2: number[] = [];
            for (let j = 0; j < H; j += 1) {
                let z = b[j] ?? 0;
                for (let i = 0; i < V; i += 1) {
                    z += (v2[i] ?? 0) * (w[i]?.[j] ?? 0);
                }
                h2.push(rng() < sigmoid(z) ? 1 : 0);
            }
            for (let i = 0; i < V; i += 1) {
                for (let j = 0; j < H; j += 1) {
                    w[i]![j] = (w[i]?.[j] ?? 0) + input.lr * ((v[i] ?? 0) * (h[j] ?? 0) - (v2[i] ?? 0) * (h2[j] ?? 0));
                }
                a[i] = (a[i] ?? 0) + input.lr * ((v[i] ?? 0) - (v2[i] ?? 0));
            }
            for (let j = 0; j < H; j += 1) {
                b[j] = (b[j] ?? 0) + input.lr * ((h[j] ?? 0) - (h2[j] ?? 0));
            }
        }
    }
    return { w: w.flat(), a: [...a], b: [...b] };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    const V = input.data[0]?.length ?? 1;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.entities.length).toBe(2 * V + input.hidden);
        expect(frame.meta["rows"]).toBe(3);
        expect(frame.meta["cols"]).toBe(Math.max(V, input.hidden));
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Number(frame.meta["reconstructionError"])).toBeGreaterThanOrEqual(0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("RestrictedBoltzmannMachine", () => {
    it("matches an independent CD-1 reference on weights and biases", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        const weights = final?.["weights"] as number[];
        const biasesVisible = final?.["biasesVisible"] as number[];
        const biasesHidden = final?.["biasesHidden"] as number[];
        expect(weights.length).toBe(expected.w.length);
        for (let i = 0; i < expected.w.length; i += 1) {
            expect(weights[i]).toBeCloseTo(expected.w[i] ?? 0, 9);
        }
        expect(biasesVisible.length).toBe(expected.a.length);
        for (let i = 0; i < expected.a.length; i += 1) {
            expect(biasesVisible[i]).toBeCloseTo(expected.a[i] ?? 0, 9);
        }
        expect(biasesHidden.length).toBe(expected.b.length);
        for (let j = 0; j < expected.b.length; j += 1) {
            expect(biasesHidden[j]).toBeCloseTo(expected.b[j] ?? 0, 9);
        }
    });

    it("keeps every reconstruction error between zero and one", () => {
        for (const frame of mod.run(mod.defaultInput)) {
            const error = Number(frame.meta["reconstructionError"]);
            expect(error).toBeGreaterThanOrEqual(0);
            expect(error).toBeLessThanOrEqual(1);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
