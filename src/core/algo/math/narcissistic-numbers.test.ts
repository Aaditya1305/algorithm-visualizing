/** Brute-force verdict check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./narcissistic-numbers";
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

function isNarcissistic(n: number): boolean {
    const digits = String(n).split("").map((d) => Number(d));
    const p = digits.length;
    return digits.reduce((sum, digit) => sum + digit ** p, 0) === n;
}

describe("Narcissistic Numbers", () => {
    for (const n of [0, 1, 5, 153, 370, 371, 407, 154, 9474, 10000]) {
        it(`classifies ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, true);
            const final = frames[frames.length - 1];
            expect(Boolean(final?.meta["narcissistic"])).toBe(isNarcissistic(n));
            expect(Number(final?.meta["finalSum"])).toBe(
                String(n).split("").reduce((sum, d, _i, all) => sum + Number(d) ** all.length, 0),
            );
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
