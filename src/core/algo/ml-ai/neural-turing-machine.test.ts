/**
 * neural-turing-machine.test.ts - Address normalization, brute-force read, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./neural-turing-machine";
import type { VisualFrame } from "@/types";

interface Input {
    memory: number[][];
    keys: number[][];
    erase: number;
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(0);
    const rows = input.memory.length + 2;
    const cols = Math.max(input.memory[0]?.length ?? 1, input.memory.length);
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

describe("Neural Turing Machine", () => {
    it("normalizes addressing weights and matches a brute-force read", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const readFrames = frames.filter((f) => f.meta["phase"] === "read");
        expect(readFrames.length).toBe(input.keys.length);
        for (const frame of readFrames) {
            const weights = frame.meta["weights"] as number[];
            const memory = frame.meta["memory"] as number[][];
            const read = frame.meta["read"] as number[];
            expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
            expect(weights.every((w) => w >= 0)).toBe(true);
            const reference = new Array<number>(memory[0]?.length ?? 0).fill(0);
            for (let row = 0; row < memory.length; row += 1) {
                for (let col = 0; col < reference.length; col += 1) {
                    reference[col] = (reference[col] ?? 0) + (weights[row] ?? 0) * (memory[row]?.[col] ?? 0);
                }
            }
            for (let col = 0; col < reference.length; col += 1) {
                expect(read[col]).toBeCloseTo(reference[col] ?? 0, 10);
            }
        }
    });

    it("keeps memory values finite and changes the memory", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const first = frames[0]?.meta["memory"] as number[][];
        const last = frames[frames.length - 1]?.meta["memory"] as number[][];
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
