/** fast-inverse-square-root.test.ts - Accuracy, refinement, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./fast-inverse-square-root";
import type { VisualFrame } from "@/types";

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

describe("Fast inverse square root", () => {
    it("approximates 1/sqrt(n) within tolerance after three iterations", () => {
        for (const value of [0.01, 0.25, 1, 2, 4, 16, 100, 12345]) {
            const frames = [...mod.run({ value, iterations: 3 })];
            checkFrames(frames);
            const x = Number(frames[frames.length - 1].meta["x"]);
            const expected = 1 / Math.sqrt(value);
            expect(Math.abs(x - expected) / expected).toBeLessThan(1e-4);
        }
    });

    it("improves on the raw magic-constant guess", () => {
        for (const value of [2, 7, 1000]) {
            const zero = [...mod.run({ value, iterations: 0 })];
            const three = [...mod.run({ value, iterations: 3 })];
            const errorZero = Number(zero[zero.length - 1].meta["relativeError"]);
            const errorThree = Number(three[three.length - 1].meta["relativeError"]);
            expect(errorThree).toBeLessThan(errorZero);
            expect(errorThree).toBeGreaterThanOrEqual(0);
        }
    });

    it("does not throw for non-positive input", () => {
        for (const value of [0, -5]) {
            const frames = [...mod.run({ value })];
            checkFrames(frames);
        }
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
