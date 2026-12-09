/** Convergence cross-checks, cycle handling, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./kaprekar-routine";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        frame.entities.forEach((e) => expect(e.id).toBeTruthy());
    });
}

function finalMeta(value: number) {
    const frames = [...mod.run({ value })];
    checkFrames(frames);
    return frames.at(-1)!.meta;
}

describe("KaprekarRoutine", () => {
    it("sends sampled four-digit numbers to 6174", () => {
        for (let value = 1000; value <= 9999; value += 37) {
            const digits = String(value);
            const distinct = new Set(digits.split(""));
            if (distinct.size < 2) continue;
            expect(finalMeta(value)["fixedPoint"], `value ${value}`).toBe(6174);
        }
    });

    it("sends three-digit numbers to 495", () => {
        for (const value of [123, 352, 998, 100]) {
            if (new Set(String(value).split("")).size < 2) continue;
            expect(finalMeta(value)["fixedPoint"]).toBe(495);
        }
    });

    it("collapses repdigits to zero", () => {
        expect(finalMeta(1111)["fixedPoint"]).toBe(0);
        expect(finalMeta(777)["fixedPoint"]).toBe(0);
    });

    it("detects the two-digit cycle instead of looping forever", () => {
        const meta = finalMeta(9);
        expect(meta["fixedPoint"]).toBeNull();
        const cycle = meta["cycle"] as number[];
        expect(cycle.length).toBe(1);
        expect(cycle[0]).toBe(9);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        [...generator];
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ value: 3524 })].map((f) => f.description);
        const b = [...mod.run({ value: 3524 })].map((f) => f.description);
        expect(a).toEqual(b);
    });
});
