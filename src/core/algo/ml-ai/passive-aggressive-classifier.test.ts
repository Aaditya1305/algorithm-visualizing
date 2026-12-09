/**
 * passive-aggressive-classifier.test.ts - Independent reference, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./passive-aggressive-classifier";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    epochs: number;
    C: number;
}

/** Independent reimplementation of the passive-aggressive weight sequence. */
function reference(input: Input): { w: number[]; updates: number; mistakes: number } {
    const w = [0, 0];
    let updates = 0;
    let mistakes = 0;
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (const row of input.points) {
            const x = row[0] ?? 0;
            const y = row[1] ?? 0;
            const label = (row[2] ?? 1) >= 0 ? 1 : -1;
            const margin = label * ((w[0] ?? 0) * x + (w[1] ?? 0) * y);
            if (margin < 1) {
                const tau = (1 - margin) / (x * x + y * y + 1 / (2 * input.C));
                w[0] = (w[0] ?? 0) + tau * label * x;
                w[1] = (w[1] ?? 0) + tau * label * y;
                updates += 1;
                if (margin < 0) {
                    mistakes += 1;
                }
            }
        }
    }
    return { w, updates, mistakes };
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(input.points.length + 1);
        expect(frame.entities.some((e) => e.id === "w")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(typeof frame.meta["accuracy"]).toBe("number");
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("PassiveAggressiveClassifier", () => {
    it("matches an independent reference on final weights and update counts", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["w0"])).toBeCloseTo(expected.w[0] ?? 0, 9);
        expect(Number(final?.["w1"])).toBeCloseTo(expected.w[1] ?? 0, 9);
        expect(final?.["updates"]).toBe(expected.updates);
        expect(final?.["mistakes"]).toBe(expected.mistakes);
    });

    it("keeps accuracy in the unit interval at every frame", () => {
        for (const frame of mod.run(mod.defaultInput)) {
            const acc = Number(frame.meta["accuracy"]);
            expect(acc).toBeGreaterThanOrEqual(0);
            expect(acc).toBeLessThanOrEqual(1);
        }
    });

    it("takes exactly one update per violated example in a single pass", () => {
        const input: Input = { points: [[1, 0, 1]], epochs: 1, C: 1 };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["updates"]).toBe(1);
    });

    it("is deterministic for a fixed input", () => {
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
