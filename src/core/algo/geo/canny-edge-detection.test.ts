/**
 * canny-edge-detection.test.ts – Vertical-step property, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./canny-edge-detection";
import type { VisualFrame } from "@/types";

interface CannyInput {
    image: number[][];
    highThreshold: number;
    lowThreshold: number;
}

function checkFrames(frames: VisualFrame[], rows: number, cols: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(rows * cols);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(cols);
    });
}

describe("CannyEdgeDetection", () => {
    it("finds the vertical step and nothing else on the default image", () => {
        const input = mod.defaultInput as CannyInput;
        const frames = [...mod.run(input)];
        const rows = input.image.length;
        const cols = input.image[0]?.length ?? 0;
        checkFrames(frames, rows, cols);
        const edges = frames[frames.length - 1]?.meta["edges"] as number[][];
        expect(edges.length).toBeGreaterThan(0);
        for (const [r, c] of edges) {
            expect(r).toBeGreaterThanOrEqual(0);
            expect(r).toBeLessThan(rows);
            expect(c).toBeGreaterThanOrEqual(2);
            expect(c).toBeLessThanOrEqual(3);
        }
        expect(frames[frames.length - 1]?.meta["edgeCount"]).toBe(edges.length);
    });

    it("returns no edges for a constant image", () => {
        const image = Array.from({ length: 5 }, () => [42, 42, 42, 42]);
        const frames = [...mod.run({ image, highThreshold: 20, lowThreshold: 5 })];
        checkFrames(frames, 5, 4);
        expect(frames[frames.length - 1]?.meta["edgeCount"]).toBe(0);
    });

    it("handles an empty image", () => {
        const frames = [...mod.run({ image: [] })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first[first.length - 1]?.meta["edges"]).toEqual(second[second.length - 1]?.meta["edges"]);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
