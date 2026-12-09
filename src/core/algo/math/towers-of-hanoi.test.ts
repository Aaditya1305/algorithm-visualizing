/** Legal-move invariant, move-count check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./towers-of-hanoi";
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

function pegsOf(frame: VisualFrame): number[][] {
    return frame.meta["pegs"] as number[][];
}

describe("Tower of Hanoi", () => {
    for (const n of [1, 2, 3, 4]) {
        it(`solves ${n} disk(s) legally in 2^n − 1 moves`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames, true);
            for (const frame of frames) {
                const pegs = pegsOf(frame);
                expect(pegs.reduce((total, peg) => total + peg.length, 0)).toBe(n);
                for (const peg of pegs) {
                    for (let i = 1; i < peg.length; i += 1) {
                        expect(peg[i - 1] as number).toBeGreaterThan(peg[i] as number);
                    }
                }
            }
            const final = frames[frames.length - 1];
            expect(Number(final?.meta["moves"])).toBe(2 ** n - 1);
            expect(pegsOf(final as VisualFrame)[2]).toEqual(
                Array.from({ length: n }, (_, i) => n - i),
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
