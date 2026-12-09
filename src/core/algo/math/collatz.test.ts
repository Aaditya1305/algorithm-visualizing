/** Brute-force orbit check, frame shape, determinism, and termination for Collatz. */
import { describe, expect, it } from "vitest";
import mod from "./collatz";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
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

function reference(n: number, maxSteps: number): number[] {
    const out = [n];
    let x = n;
    let steps = 0;
    while (x !== 1 && steps < maxSteps) {
        x = x % 2 === 0 ? x / 2 : 3 * x + 1;
        out.push(x);
        steps += 1;
    }
    return out;
}

describe("Collatz Sequence", () => {
    for (const n of [1, 2, 3, 6, 7, 27, 97]) {
        it(`follows the reference orbit from ${n}`, () => {
            const frames = [...mod.run({ n, maxSteps: 500 })];
            checkFrames(frames, n >= 3);
            const final = frames[frames.length - 1]?.meta;
            const expected = reference(n, 500);
            expect(final?.["sequence"]).toEqual(expected);
            expect(final?.["steps"]).toBe(expected.length - 1);
            expect(final?.["peak"]).toBe(Math.max(...expected));
            expect(final?.["reachedOne"]).toBe(expected[expected.length - 1] === 1);
        });
    }

    it("every consecutive pair obeys the 3n+1 rule", () => {
        const frames = [...mod.run({ n: 27, maxSteps: 500 })];
        const sequence = frames[frames.length - 1]?.meta["sequence"] as number[];
        for (let i = 1; i < sequence.length; i += 1) {
            const prev = sequence[i - 1] as number;
            const next = sequence[i] as number;
            expect(next).toBe(prev % 2 === 0 ? prev / 2 : 3 * prev + 1);
        }
    });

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
