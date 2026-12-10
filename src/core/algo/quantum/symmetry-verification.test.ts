/** symmetry-verification.test.ts - Analytic Bell oracle, brute-force channel, frame shape. */

import { describe, expect, it } from "vitest";
import mod, {
    applyBitFlip,
    densityFromAmplitudes,
    projectEven,
    trace,
} from "./symmetry-verification";
import type { VisualFrame } from "@/types";

/** Explicit 4x4 bit-flip operator on one qubit, for the brute-force channel. */
function flipMatrix(qubit: number): number[][] {
    const matrix = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
    for (let i = 0; i < 4; i += 1) {
        const flipped = i ^ (1 << (1 - qubit));
        matrix[flipped]![i] = 1;
    }
    return matrix;
}

function matMul(a: number[][], b: number[][]): number[][] {
    return a.map((row) =>
        b[0]!.map((_, j) => row.reduce((sum, value, k) => sum + value * (b[k]?.[j] ?? 0), 0)),
    );
}

function transpose(matrix: number[][]): number[][] {
    return matrix.map((row, i) => row.map((_, j) => matrix[j]?.[i] ?? 0));
}

/** Sum over the four Kraus combinations K_i rho K_i^dagger. */
function bruteForceNoise(rho: number[][], p: number): number[][] {
    const x0 = flipMatrix(0);
    const x1 = flipMatrix(1);
    const identity = Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 4 }, (_, j) => (i === j ? 1 : 0)),
    );
    const channels = [
        { operator: identity, weight: (1 - p) * (1 - p) },
        { operator: x0, weight: p * (1 - p) },
        { operator: x1, weight: p * (1 - p) },
        { operator: matMul(x0, x1), weight: p * p },
    ];
    let result = Array.from({ length: 4 }, () => new Array<number>(4).fill(0));
    for (const channel of channels) {
        const term = matMul(matMul(channel.operator, rho), transpose(channel.operator));
        result = result.map((row, i) =>
            row.map((value, j) => value + channel.weight * (term[i]?.[j] ?? 0)),
        );
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(16);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Symmetry verification", () => {
    it("matches the closed-form Bell state results for every noise level", () => {
        for (const p of [0, 0.05, 0.1, 0.25, 0.5]) {
            const frames = [...mod.run({ noise: p })];
            const final = frames[frames.length - 1]?.meta;
            const even = (1 - p) * (1 - p) + p * p;
            expect(Number(final?.["acceptance"])).toBeCloseTo(even, 12);
            expect(Number(final?.["verified"])).toBeCloseTo(1, 12);
            expect(Number(final?.["unverified"])).toBeCloseTo((1 - 2 * p) * (1 - 2 * p), 12);
            expect(Number(final?.["evenWeight"]) + Number(final?.["oddWeight"])).toBeCloseTo(1, 12);
        }
    });

    it("agrees with a brute-force Kraus sum for the noisy state", () => {
        const amplitude = 1 / Math.SQRT2;
        const initial = densityFromAmplitudes([amplitude, 0, 0, amplitude]);
        for (const p of [0, 0.1, 0.3, 0.5]) {
            let fast = applyBitFlip(initial, 0, p, 2);
            fast = applyBitFlip(fast, 1, p, 2);
            const slow = bruteForceNoise(initial, p);
            for (let i = 0; i < 4; i += 1) {
                for (let j = 0; j < 4; j += 1) {
                    expect(fast[i]?.[j]).toBeCloseTo(slow[i]?.[j] ?? 0, 12);
                }
            }
            expect(trace(fast)).toBeCloseTo(1, 12);
            const projected = projectEven(fast);
            expect(trace(projected)).toBeGreaterThanOrEqual(-1e-12);
            expect(trace(projected)).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["verified"]).toBeCloseTo(1, 12);
        expect(final?.["unverified"]).toBeCloseTo(0.64, 12);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
