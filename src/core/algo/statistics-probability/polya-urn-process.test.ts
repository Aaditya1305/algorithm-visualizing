/** polya-urn-process.test.ts - Conservation, monotonicity, expected proportion, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./polya-urn-process";
import type { VisualFrame } from "@/types";

interface Input {
    red: number;
    blue: number;
    draws: number;
    seed: number;
}

function finalMeta(input: Input): Record<string, unknown> {
    const frames = [...mod.run(input)];
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Polya Urn Process", () => {
    it("conserves and only grows the ball counts", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        expect(Number(final?.["red"]) + Number(final?.["blue"])).toBe(input.red + input.blue + input.draws);
        let previous = input.red + input.blue;
        for (const frame of frames) {
            const total = Number(frame.meta["red"]) + Number(frame.meta["blue"]);
            expect(total).toBeGreaterThanOrEqual(previous);
            previous = total;
        }
        expect(Number(final?.["red"])).toBeGreaterThanOrEqual(input.red);
        expect(Number(final?.["blue"])).toBeGreaterThanOrEqual(input.blue);
    });

    it("has expected final proportion equal to the initial proportion", () => {
        const input = mod.defaultInput as Input;
        const expected = input.red / (input.red + input.blue);
        const seeds = Array.from({ length: 100 }, (_unused, index) => index + 1);
        const average =
            seeds.reduce((sum, seed) => sum + Number(finalMeta({ ...input, seed })["proportion"]), 0) /
            seeds.length;
        expect(average).toBeCloseTo(expected, 1);
    });

    it("is deterministic and terminates", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
