/**
 * bilateral-filter.test.ts – independent reference implementation, constant
 * image, range bounds, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./bilateral-filter";
import type { VisualFrame } from "@/types";

function reference(image: number[][], radius: number, sigmaSpace: number, sigmaRange: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
            const center = image[r]?.[c] ?? 0;
            let weightSum = 0;
            let valueSum = 0;
            for (let dr = -radius; dr <= radius; dr += 1) {
                for (let dc = -radius; dc <= radius; dc += 1) {
                    const nr = r + dr;
                    const nc = c + dc;
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                    const value = image[nr]?.[nc] ?? 0;
                    const spatial = Math.exp(-(dr * dr + dc * dc) / (2 * sigmaSpace * sigmaSpace));
                    const range = Math.exp(-((value - center) ** 2) / (2 * sigmaRange * sigmaRange));
                    weightSum += spatial * range;
                    valueSum += spatial * range * value;
                }
            }
            return weightSum > 0 ? valueSum / weightSum : center;
        }),
    );
}

function finalValues(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const out = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        const r = Number(entity.metadata["row"]);
        const c = Number(entity.metadata["col"]);
        (out[r] as number[])[c] = Number(entity.metadata["value"]);
    }
    return out;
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

describe("BilateralFilter", () => {
    it("matches an independent reference implementation", () => {
        const input = mod.defaultInput as { image: number[][]; radius: number; sigmaSpace: number; sigmaRange: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const expected = reference(input.image, input.radius, input.sigmaSpace, input.sigmaRange);
        const actual = finalValues(frames);
        for (let r = 0; r < expected.length; r += 1) {
            for (let c = 0; c < (expected[r]?.length ?? 0); c += 1) {
                expect(actual[r]?.[c]).toBeCloseTo(expected[r]?.[c] as number, 5);
            }
        }
    });

    it("reproduces a constant image exactly", () => {
        const image = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 77));
        const frames = [...mod.run({ image, radius: 2, sigmaSpace: 1.5, sigmaRange: 30 })];
        for (const row of finalValues(frames)) {
            for (const value of row) expect(value).toBeCloseTo(77, 6);
        }
    });

    it("stays inside the input range", () => {
        const input = mod.defaultInput as { image: number[][] };
        const flat = input.image.flat();
        const low = Math.min(...flat);
        const high = Math.max(...flat);
        for (const row of finalValues([...mod.run(mod.defaultInput)])) {
            for (const value of row) {
                expect(value).toBeGreaterThanOrEqual(low - 1e-9);
                expect(value).toBeLessThanOrEqual(high + 1e-9);
            }
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalValues(first)).toEqual(finalValues(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
