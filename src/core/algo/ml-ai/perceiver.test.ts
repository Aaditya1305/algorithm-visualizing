/**
 * perceiver.test.ts - Attention normalization, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./perceiver";
import type { VisualFrame } from "@/types";

interface Input {
    tokens: number[][];
    latents: number[][];
    blocks: number;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(2);
    const rows = input.latents.length + input.tokens.length;
    const cols = Math.max(...input.latents.map((r) => r.length), ...input.tokens.map((r) => r.length));
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Perceiver", () => {
    it("produces normalized cross-attention rows", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const softmaxFrames = frames.filter((f) => f.meta["phase"] === "cross-softmax");
        expect(softmaxFrames.length).toBe(input.blocks);
        for (const frame of softmaxFrames) {
            const attention = frame.meta["attention"] as number[][];
            expect(attention.length).toBe(input.latents.length);
            for (const row of attention) {
                expect(row.length).toBe(input.tokens.length);
                expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
                expect(row.every((w) => w >= 0)).toBe(true);
            }
        }
    });

    it("keeps every latent finite and changes it across blocks", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = frames[0]?.meta["latents"] as number[][];
        const last = frames[frames.length - 1]?.meta["latents"] as number[][];
        for (const row of last) {
            expect(row.every((v) => Number.isFinite(v))).toBe(true);
        }
        expect(JSON.stringify(last)).not.toBe(JSON.stringify(first));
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
