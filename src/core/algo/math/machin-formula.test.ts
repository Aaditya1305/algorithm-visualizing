/** Accuracy against Math.PI, convergence, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./machin-formula";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const pi = Number(frame.meta["pi"]);
        expect(Number.isFinite(pi)).toBe(true);
    });
}

function finalPi(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]!.meta["pi"]);
}

describe("Machin's Formula", () => {
    it("converges to pi for a range of term limits", () => {
        for (const maxTerms of [1, 2, 4, 6, 8, 12, 20]) {
            const frames = [...mod.run({ maxTerms })];
            checkFrames(frames);
            const pi = finalPi(frames);
            if (maxTerms >= 12) expect(pi).toBeCloseTo(Math.PI, 12);
            else if (maxTerms >= 8) expect(Math.abs(pi - Math.PI)).toBeLessThan(1e-9);
            else expect(Math.abs(pi - Math.PI)).toBeLessThan(1);
        }
    });

    it("improves the error as more terms are allowed", () => {
        const error = (maxTerms: number): number =>
            Math.abs(finalPi([...mod.run({ maxTerms })]) - Math.PI);
        expect(error(6)).toBeLessThan(error(2));
        expect(error(12)).toBeLessThan(error(6));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
