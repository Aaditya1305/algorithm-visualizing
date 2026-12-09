/**
 * barlow-twins.test.ts - Independent loss, diagonal property, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./barlow-twins";
import type { VisualFrame } from "@/types";

interface Input {
    viewA: number[][];
    viewB: number[][];
    lambda: number;
}

function standardize(view: number[][]): number[][] {
    const rows = view.length;
    const cols = view[0]?.length ?? 0;
    const out = view.map((row) => row.slice());
    for (let j = 0; j < cols; j += 1) {
        const mean = out.reduce((sum, row) => sum + (row[j] ?? 0), 0) / rows;
        const variance = out.reduce((sum, row) => sum + ((row[j] ?? 0) - mean) ** 2, 0) / rows;
        const std = Math.sqrt(variance) + 1e-8;
        for (let i = 0; i < rows; i += 1) out[i]![j] = ((out[i]![j] ?? 0) - mean) / std;
    }
    return out;
}

function correlation(a: number[][], b: number[][]): number[][] {
    const n = a.length;
    const p = a[0]!.length;
    const q = b[0]!.length;
    const c = Array.from({ length: p }, () => new Array<number>(q).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < p; j += 1) {
            for (let k = 0; k < q; k += 1) c[j]![k] = (c[j]![k] ?? 0) + (a[i]![j] ?? 0) * (b[i]![k] ?? 0);
        }
    }
    return c.map((row) => row.map((value) => value / n));
}

function referenceLoss(input: Input): number {
    const c = correlation(standardize(input.viewA), standardize(input.viewB));
    let loss = 0;
    for (let j = 0; j < c.length; j += 1) {
        for (let k = 0; k < c[j]!.length; k += 1) {
            loss += j === k ? (1 - c[j]![k]!) ** 2 : input.lambda * c[j]![k]! ** 2;
        }
    }
    return loss;
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBe(8);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(9);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("BarlowTwins", () => {
    it("matches an independent cross-correlation loss", () => {
        const input = mod.defaultInput as Input;
        const frames = framesOf(input);
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["loss"])).toBeCloseTo(referenceLoss(input), 10);
    });

    it("has a unit diagonal when the two views are identical", () => {
        const view = [
            [1, 2, 0.5],
            [0.5, -1, 2],
            [2, 0, -0.5],
            [-1, 1, 1],
        ];
        const frames = framesOf({ viewA: view, viewB: view, lambda: 0.01 });
        checkFrames(frames);
        const c = frames[3]?.meta["cMatrix"] as number[][];
        for (let j = 0; j < c.length; j += 1) expect(c[j]![j]).toBeCloseTo(1, 6);
        expect(Number(frames[frames.length - 1]?.meta["invariance"])).toBeCloseTo(0, 10);
    });

    it("has a non-negative loss and deterministic frames", () => {
        const frames = framesOf(mod.defaultInput);
        expect(Number(frames[frames.length - 1]?.meta["loss"])).toBeGreaterThanOrEqual(0);
        expect(framesOf(mod.defaultInput)).toEqual(frames);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(8);
        expect(generator.next().done).toBe(true);
    });
});
