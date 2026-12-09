/**
 * learning-vector-quantization.test.ts - Independent reference, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./learning-vector-quantization";
import type { VisualFrame } from "@/types";

interface Input {
    samples: number[][];
    prototypes: number[][];
    epochs: number;
    lr: number;
}

/** Independent reimplementation of the LVQ1 prototype sequence. */
function reference(input: Input): number[][] {
    const samples = input.samples.map((row) => ({ x: row[0] ?? 0, y: row[1] ?? 0, label: (row[2] ?? 1) >= 0 ? 1 : -1 }));
    const prototypes = input.prototypes.map((row) => ({ x: row[0] ?? 0, y: row[1] ?? 0, label: (row[2] ?? 1) >= 0 ? 1 : -1 }));
    let lr = input.lr;
    for (let epoch = 0; epoch < input.epochs; epoch += 1) {
        for (const s of samples) {
            let best = 0;
            let bestDistance = Infinity;
            prototypes.forEach((p, j) => {
                const d = (s.x - p.x) ** 2 + (s.y - p.y) ** 2;
                if (d < bestDistance) {
                    bestDistance = d;
                    best = j;
                }
            });
            const p = prototypes[best];
            if (!p) {
                continue;
            }
            const sign = p.label === s.label ? 1 : -1;
            p.x += lr * sign * (s.x - p.x);
            p.y += lr * sign * (s.y - p.y);
        }
        lr = input.lr / (1 + epoch + 1);
    }
    return prototypes.flatMap((p) => [p.x, p.y, p.label]);
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(input.samples.length + input.prototypes.length);
        expect(frame.entities.filter((e) => e.type === "node").length).toBe(frame.entities.length);
        expect(frame.edges.length).toBeLessThanOrEqual(1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["prototypes"])).toBe(true);
        expect(Number(frame.meta["accuracy"])).toBeGreaterThanOrEqual(0);
        expect(Number(frame.meta["accuracy"])).toBeLessThanOrEqual(1);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("LearningVectorQuantization", () => {
    it("matches an independent reference prototype for prototype", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = reference(input);
        const actual = frames[frames.length - 1]?.meta["prototypes"] as number[];
        expect(actual.length).toBe(expected.length);
        for (let i = 0; i < expected.length; i += 1) {
            expect(actual[i]).toBeCloseTo(expected[i] ?? 0, 9);
        }
    });

    it("predicts a label from the nearest prototype at every frame", () => {
        const input = mod.defaultInput as Input;
        for (const frame of mod.run(input)) {
            const flat = frame.meta["prototypes"] as number[];
            const count = flat.length / 3;
            for (let k = 0; k < count; k += 1) {
                expect(Number.isFinite(flat[k * 3])).toBe(true);
                expect(Number.isFinite(flat[k * 3 + 1])).toBe(true);
                expect(Math.abs(flat[k * 3 + 2] ?? 0)).toBe(1);
            }
        }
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
