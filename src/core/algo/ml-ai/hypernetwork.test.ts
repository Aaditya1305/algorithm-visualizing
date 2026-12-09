/**
 * hypernetwork.test.ts - Generated-layer consistency, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hypernetwork";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(15);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Hypernetwork", () => {
    it("reproduces the target layer from the generated parameters", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const weight = final["weight"] as number[][];
        const bias = final["bias"] as number[];
        const x = final["x"] as number[];
        const target = final["target"] as number[];
        const output = final["output"] as number[];
        const reference = weight.map((row, i) => row.reduce((total, w, j) => total + w * (x[j] ?? 0), bias[i] ?? 0));
        for (let i = 0; i < reference.length; i += 1) {
            expect(output[i]).toBeCloseTo(reference[i] ?? 0, 12);
        }
        const expectedLoss = 0.5 * reference.reduce((total, value, i) => total + (value - (target[i] ?? 0)) ** 2, 0);
        expect(Number(final["loss"])).toBeCloseTo(expectedLoss, 12);
        expect(Number(final["loss"])).toBeGreaterThanOrEqual(0);
    });

    it("keeps generated parameters finite", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const weight = final["weight"] as number[][];
        const hidden = final["hidden"] as number[];
        expect(hidden.every((v) => Number.isFinite(v))).toBe(true);
        expect(weight.flat().every((v) => Number.isFinite(v))).toBe(true);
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
