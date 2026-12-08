/** kahan-summation.test.ts - Exactness on integers, improved accuracy, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./kahan-summation";
import type { VisualFrame } from "@/types";

function naive(values: number[]): number {
    let sum = 0;
    for (const value of values) sum += value;
    return sum;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Kahan summation", () => {
    it("returns the exact sum for exactly representable integers", () => {
        const cases = [
            [1, 2, 3, 4, 5],
            [-10, 3, 7, 100, -50],
            [0, 0, 0],
            [2 ** 40, 1, 2 ** 40],
        ];
        for (const values of cases) {
            const frames = [...mod.run({ values })];
            checkFrames(frames);
            const sum = Number(frames[frames.length - 1].meta["sum"]);
            expect(sum).toBe(values.reduce((acc, value) => acc + value, 0));
        }
    });

    it("recovers small terms that naive summation loses", () => {
        const values = [1e16, 1, 1, -1e16];
        const frames = [...mod.run({ values })];
        checkFrames(frames);
        const sum = Number(frames[frames.length - 1].meta["sum"]);
        expect(sum).toBe(2);
        expect(naive(values)).toBe(0);
    });

    it("is at least as accurate as naive summation on 0.1 + 0.2 + 0.3", () => {
        const values = [0.1, 0.2, 0.3];
        const frames = [...mod.run({ values })];
        const sum = Number(frames[frames.length - 1].meta["sum"]);
        expect(Math.abs(sum - 0.6)).toBeLessThanOrEqual(Math.abs(naive(values) - 0.6));
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
