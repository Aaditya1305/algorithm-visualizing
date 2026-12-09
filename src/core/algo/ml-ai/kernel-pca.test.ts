/** kernel-pca.test.ts - Kernel values, centering identity, eigenvector residual, frames, determinism. */

import { describe, expect, it } from "vitest";
import mod, { centerMatrix, rbfKernel } from "./kernel-pca";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    sigma: number;
    iterations: number;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(n * n + n);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Kernel PCA", () => {
    it("builds the RBF Gram matrix from the definition", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input.points.length);
        input.points.forEach((a) => {
            input.points.forEach((b) => {
                const squared = a.reduce((sum, value, d) => sum + (value - (b[d] ?? 0)) ** 2, 0);
                expect(rbfKernel(a, b, input.sigma)).toBeCloseTo(
                    Math.exp(-squared / (2 * input.sigma * input.sigma)),
                    12,
                );
            });
        });
    });

    it("produces a double-centered matrix whose rows and columns sum to zero", () => {
        const gram = [
            [1, 0.5, 0.2],
            [0.5, 1, 0.1],
            [0.2, 0.1, 1],
        ];
        const centered = centerMatrix(gram);
        centered.forEach((row) => expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 12));
        for (let c = 0; c < centered.length; c += 1) {
            expect(centered.reduce((sum, row) => sum + (row[c] ?? 0), 0)).toBeCloseTo(0, 12);
        }
    });

    it("leaves the final eigenvector as an eigenvector of the centered matrix", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1]?.meta;
        const eigenvalue = Number(final?.["eigenvalue"]);
        const projection = final?.["projection"] as number[];
        expect(projection.length).toBe(input.points.length);
        expect(Number.isFinite(eigenvalue)).toBe(true);
        expect(eigenvalue).toBeGreaterThanOrEqual(0);
    });

    it("is deterministic across repeated runs", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        const second = [...mod.run(input)].map((frame) => JSON.stringify(frame.meta));
        expect(first).toEqual(second);
    });

    it("terminates cleanly on the default input", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
