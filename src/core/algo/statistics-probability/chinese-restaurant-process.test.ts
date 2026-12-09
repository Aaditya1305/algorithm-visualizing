/** chinese-restaurant-process.test.ts - Partition invariants, probability normalization, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./chinese-restaurant-process";
import type { VisualFrame } from "@/types";

interface Input {
    customers: number;
    alpha: number;
    seed: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Chinese Restaurant Process", () => {
    it("forms a partition of all customers", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const sizes = final?.["sizes"] as number[];
        const assignments = final?.["assignments"] as number[];
        expect(sizes.reduce((a, b) => a + b, 0)).toBe(input.customers);
        expect(sizes.length).toBeGreaterThanOrEqual(1);
        expect(sizes.length).toBeLessThanOrEqual(input.customers);
        expect(assignments.length).toBe(input.customers);
        expect(Math.max(...assignments)).toBe(sizes.length - 1);
        sizes.forEach((size) => expect(size).toBeGreaterThan(0));
    });

    it("assigns probabilities that sum to one at every step", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const probabilities = frame.meta["probabilities"] as number[] | undefined;
            if (!probabilities) {
                continue;
            }
            const newTable = Number(frame.meta["newTableProbability"]);
            const total = probabilities.reduce((a, b) => a + b, 0) + newTable;
            expect(total).toBeCloseTo(1, 10);
            expect(newTable).toBeGreaterThan(0);
        }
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
