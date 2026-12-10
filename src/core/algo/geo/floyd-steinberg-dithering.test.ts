/**
 * floyd-steinberg-dithering.test.ts – independent error-diffusion oracle,
 * tone preservation, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./floyd-steinberg-dithering";
import type { VisualFrame } from "@/types";

function clamp(value: number): number {
    return Math.max(0, Math.min(255, value));
}

/** Straightforward reference implementation of error diffusion. */
function oracle(image: number[][], threshold: number): number[][] {
    const buffer = image.map((row) => row.map(clamp));
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const output = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const old = buffer[r]?.[c] ?? 0;
            const quantized = old < threshold ? 0 : 255;
            (output[r] as number[])[c] = quantized === 255 ? 1 : 0;
            const error = old - quantized;
            const shares: Array<[[number, number], number]> = [
                [[r, c + 1], (7 / 16) * error],
                [[r + 1, c - 1], (3 / 16) * error],
                [[r + 1, c], (5 / 16) * error],
                [[r + 1, c + 1], (1 / 16) * error],
            ];
            for (const [[nr, nc], share] of shares) {
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                (buffer[nr] as number[])[nc] = clamp(((buffer[nr] as number[])[nc] as number) + share);
            }
        }
    }
    return output;
}

function finalGrid(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const encoded = (last?.meta["grid"] ?? []) as string[];
    return encoded.map((row) => [...row].map(Number));
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("FloydSteinbergDithering", () => {
    it("matches the independent reference implementation", () => {
        const input = mod.defaultInput as { image: number[][]; threshold: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(finalGrid(frames)).toEqual(oracle(input.image, input.threshold));
    });

    it("preserves the average tone with two output levels", () => {
        const input = mod.defaultInput as { image: number[][]; threshold: number };
        const grid = finalGrid([...mod.run(mod.defaultInput)]);
        const flatIn = input.image.flat();
        const flatOut = grid.flat();
        expect(flatOut.every((value) => value === 0 || value === 1)).toBe(true);
        const meanIn = flatIn.reduce((a, b) => a + b, 0) / flatIn.length;
        const meanOut = (flatOut.reduce((a, b) => a + b, 0) / flatOut.length) * 255;
        expect(Math.abs(meanIn - meanOut)).toBeLessThan(15);
    });

    it("keeps the tone of a constant image on average", () => {
        const image = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 200));
        const grid = finalGrid([...mod.run({ image, threshold: 128 })]);
        const mean = (grid.flat().reduce((a, b) => a + b, 0) / grid.flat().length) * 255;
        expect(Math.abs(mean - 200)).toBeLessThan(15);

        const dark = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => 40));
        const darkGrid = finalGrid([...mod.run({ image: dark, threshold: 128 })]);
        const darkMean = (darkGrid.flat().reduce((a, b) => a + b, 0) / darkGrid.flat().length) * 255;
        expect(Math.abs(darkMean - 40)).toBeLessThan(15);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalGrid(first)).toEqual(finalGrid(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
