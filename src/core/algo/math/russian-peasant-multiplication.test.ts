/** Brute-force product check, invariant, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./russian-peasant-multiplication";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function num(frame: VisualFrame, key: string): number {
    return Number(frame.meta[key]);
}

describe("Russian Peasant Multiplication", () => {
    for (const [a, b] of [[13, 11], [7, 6], [0, 5], [1, 1], [255, 3], [100, 0]] as const) {
        it(`computes ${a} × ${b}`, () => {
            const frames = [...mod.run({ a, b })];
            checkFrames(frames, a > 0);
            const final = frames[frames.length - 1];
            expect(final && num(final, "product")).toBe(a * b);
            for (const frame of frames) {
                // The invariant result + x*y holds everywhere except the pending odd-add frame.
                if (frame.codeLineNumber !== 2) {
                    expect(num(frame, "result") + num(frame, "x") * num(frame, "y")).toBe(a * b);
                }
            }
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
