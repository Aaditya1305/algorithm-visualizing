/**
 * prony-method.test.ts - Reconstruction reference, root recovery, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod from "./prony-method";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(12);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

/** Generate samples from two exponentials. */
function samplesOf(bases: number[], amplitudes: number[]): number[] {
    return Array.from({ length: 4 }, (_unused, n) =>
        amplitudes.reduce((total, a, k) => total + a * (bases[k] ?? 0) ** n, 0),
    );
}

describe("Prony's Method", () => {
    it("recovers the bases and amplitudes of random two-exponential signals", () => {
        let seed = 17;
        const next = () => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0xffffffff;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const r1 = 0.2 + next() * 0.6;
            const r2 = 1.2 + next() * 1.5;
            const A1 = 0.5 + next() * 4;
            const A2 = 0.5 + next() * 4;
            const frames = [...mod.run({ bases: [r1, r2], amplitudes: [A1, A2] })];
            checkFrames(frames);
            const final = frames[frames.length - 1]?.meta;
            const roots = final?.["roots"] as number[];
            const amplitudes = final?.["amplitudes"] as number[];
            expect(roots[0]).toBeCloseTo(r1, 6);
            expect(roots[1]).toBeCloseTo(r2, 6);
            expect(amplitudes[0]).toBeCloseTo(A1, 6);
            expect(amplitudes[1]).toBeCloseTo(A2, 6);
            expect(Number(final?.["residual"])).toBeLessThan(1e-8);
            expect(final?.["ok"]).toBe(true);
        }
    });

    it("satisfies the linear prediction equations it solved", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const coefficients = frames[frames.length - 1]?.meta["coefficients"] as number[];
        const samples = frames[frames.length - 1]?.meta["samples"] as number[];
        const [a1, a2] = coefficients as [number, number];
        for (let n = 2; n < samples.length; n += 1) {
            expect(a1 * samples[n - 1]! + a2 * samples[n - 2]!).toBeCloseTo(samples[n]!, 9);
        }
    });

    it("rebuilds the input samples from the reported model", () => {
        const bases = [0.8, 1.5];
        const amplitudes = [2, -1];
        const samples = samplesOf(bases, amplitudes);
        const frames = [...mod.run({ samples })];
        checkFrames(frames);
        const final = frames[frames.length - 1]?.meta;
        const reconstructed = final?.["reconstructed"] as number[];
        reconstructed.forEach((value, n) => expect(value).toBeCloseTo(samples[n]!, 8));
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.meta);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(9);
        expect(generator.next().done).toBe(true);
    });
});
