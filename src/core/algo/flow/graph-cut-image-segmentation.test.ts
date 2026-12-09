/**
 * graph-cut-image-segmentation.test.ts – Property checks for Graph-Cut Segmentation.
 *
 * Exhaustively enumerates every labeling on a 3×3 image and confirms that the
 * reported cut is the global minimum of the same energy.
 */

import { describe, expect, it } from "vitest";
import segmentation from "./graph-cut-image-segmentation";

function collect(input: unknown) {
    return [...segmentation.run(input)];
}

function bruteForceEnergy(pixels: number[][], lambda: number, maxValue: number): number {
    const rows = pixels.length;
    const cols = pixels[0]?.length ?? 0;
    const n = rows * cols;
    const valueAt = (r: number, c: number): number =>
        Math.max(0, Math.min(maxValue, pixels[r]?.[c] ?? 0));
    const idAt = (r: number, c: number): number => r * cols + c;
    const pairs: Array<[number, number]> = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            if (r + 1 < rows) pairs.push([idAt(r, c), idAt(r + 1, c)]);
            if (c + 1 < cols) pairs.push([idAt(r, c), idAt(r, c + 1)]);
        }
    }
    let best = Infinity;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const label = (id: number): boolean => ((mask >> id) & 1) === 1;
        let energy = 0;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const id = idAt(r, c);
                energy += label(id) ? maxValue - valueAt(r, c) : valueAt(r, c);
            }
        }
        for (const [a, b] of pairs) {
            if (label(a) !== label(b)) energy += lambda;
        }
        best = Math.min(best, energy);
    }
    return best;
}

describe("GraphCutImageSegmentation", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(segmentation.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const pseudo = segmentation.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(segmentation.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = segmentation.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("matches the brute-force minimum energy", () => {
        const pixels = [
            [0, 0, 1],
            [0, 9, 0],
            [2, 0, 0],
        ];
        const lambda = 2;
        const maxValue = 10;
        const frames = collect({ rows: 3, cols: 3, pixels, lambda, maxValue });
        const last = frames[frames.length - 1];
        const expected = bruteForceEnergy(pixels, lambda, maxValue);
        expect(last?.meta.minCut).toBe(expected);
        expect(last?.meta.energy).toBe(expected);
    });

    it("pays the smoothness penalty once per boundary edge", () => {
        const frames = collect(segmentation.defaultInput);
        const last = frames[frames.length - 1];
        const boundaryEdges = last?.edges.filter((edge) => edge.state === "path").length ?? 0;
        expect(last?.meta.smoothCost).toBe(boundaryEdges * 3);
    });

    it("is deterministic for the same input", () => {
        const first = collect(segmentation.defaultInput);
        const second = collect(segmentation.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
        expect(second.map((f) => f.meta.flow)).toEqual(first.map((f) => f.meta.flow));
    });
});
