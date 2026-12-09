/** KT cross-check, prefix monotonicity, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./context-tree-weighting";
import type { VisualFrame } from "@/types";

function ktProbability(n0: number, n1: number): number {
    let num = 1;
    let den = 1;
    for (let k = 0; k < n0; k += 1) num *= k + 0.5;
    for (let k = 0; k < n1; k += 1) num *= k + 0.5;
    for (let k = 1; k <= n0 + n1; k += 1) den *= k;
    return num / den;
}

function checkFrames(frames: VisualFrame[], bitLength: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.entities.length).toBe(bitLength);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("ContextTreeWeighting", () => {
    it("matches the exact KT code length at depth zero", () => {
        for (const bits of ["", "0", "1", "010011000111", "111111", "000111000111"]) {
            const frames = [...mod.run({ bits, depth: 0 })];
            checkFrames(frames, bits.length);
            const n0 = [...bits].filter((b) => b === "0").length;
            const n1 = bits.length - n0;
            const expected = -Math.log2(ktProbability(n0, n1));
            expect(frames.at(-1)!.meta["codeLength"] as number).toBeCloseTo(expected, 9);
        }
    });

    it("never decreases the code length as bits are appended", () => {
        const frames = [...mod.run({ bits: "101100101", depth: 4 })];
        let previous = 0;
        for (const frame of frames) {
            const current = frame.meta["codeLength"] as number;
            expect(current).toBeGreaterThanOrEqual(previous - 1e-9);
            previous = current;
        }
        expect(previous).toBeGreaterThan(0);
    });

    it("keeps probabilities in the unit interval", () => {
        for (const frame of mod.run({ bits: "010101110", depth: 3 })) {
            const p = frame.meta["probability"] as number;
            expect(p).toBeGreaterThan(0);
            expect(p).toBeLessThanOrEqual(1 + 1e-12);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        const frames = [...generator];
        expect(frames.length).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ bits: "001101", depth: 2 })].map((f) => f.meta["codeLength"]);
        const b = [...mod.run({ bits: "001101", depth: 2 })].map((f) => f.meta["codeLength"]);
        expect(a).toEqual(b);
    });
});
