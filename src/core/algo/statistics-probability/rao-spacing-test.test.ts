/**
 * rao-spacing-test.test.ts - Independent U statistic, uniformity and rotation
 * properties, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./rao-spacing-test";
import type { VisualFrame } from "@/types";

const TWO_PI = 2 * Math.PI;

function toRadians(degrees: number): number {
    return (degrees * Math.PI) / 180;
}

function referenceU(angles: number[]): number {
    const sorted = angles
        .map((a) => ((toRadians(a) % TWO_PI) + TWO_PI) % TWO_PI)
        .sort((a, b) => a - b);
    const n = sorted.length;
    const spacings = sorted.map((r, i) => (i + 1 < n ? sorted[i + 1]! : sorted[0]! + TWO_PI) - r);
    const expected = TWO_PI / n;
    return 0.5 * spacings.reduce((sum, spacing) => sum + Math.abs(spacing - expected), 0);
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function finalU(frames: VisualFrame[]): number {
    return Number(frames[frames.length - 1]?.meta["u"]);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBe(7);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    expect(frames[frames.length - 1]?.edges.length).toBe(n);
}

describe("RaoSpacingTest", () => {
    it("matches an independent U statistic", () => {
        const angles = (mod.defaultInput as { angles: number[] }).angles;
        const frames = framesOf(mod.defaultInput);
        checkFrames(frames, angles.length);
        expect(finalU(frames)).toBeCloseTo(referenceU(angles), 12);
    });

    it("reports near-zero U for equally spaced angles", () => {
        const angles = Array.from({ length: 6 }, (_v, i) => i * 60);
        const frames = framesOf({ angles });
        checkFrames(frames, 6);
        expect(finalU(frames)).toBeCloseTo(0, 12);
    });

    it("is invariant under rotation", () => {
        const angles = (mod.defaultInput as { angles: number[] }).angles;
        const rotated = angles.map((a) => (a + 37) % 360);
        expect(finalU(framesOf({ angles: rotated }))).toBeCloseTo(finalU(framesOf({ angles })), 12);
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(mod.defaultInput)).toEqual(framesOf(mod.defaultInput));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(7);
        expect(generator.next().done).toBe(true);
    });
});
