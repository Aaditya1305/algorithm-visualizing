/** Brute-force combination check, frame shape, determinism, and termination for Gosper's hack. */
import { describe, expect, it } from "vitest";
import mod from "./gosper-hack";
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

function popcount(x: number): number {
    let count = 0;
    let v = x;
    while (v > 0) {
        count += v & 1;
        v >>>= 1;
    }
    return count;
}

function expectedMasks(bits: number, choose: number): number[] {
    const out: number[] = [];
    for (let mask = 0; mask < 1 << bits; mask += 1) if (popcount(mask) === choose) out.push(mask);
    return out;
}

function collected(frames: VisualFrame[]): number[] {
    return frames.filter((f) => f.codeLineNumber === 2).map((f) => f.meta["pattern"] as number);
}

describe("Gosper's Hack", () => {
    for (let bits = 0; bits <= 8; bits += 1) {
        for (let choose = 0; choose <= bits; choose += 1) {
            it(`enumerates all ${choose}-subsets of ${bits} bits in order`, () => {
                const frames = [...mod.run({ bits, choose })];
                checkFrames(frames, choose > 0 && choose < bits);
                const expected = expectedMasks(bits, choose);
                expect(collected(frames)).toEqual(expected);
                expect(frames[frames.length - 1]?.meta["count"]).toBe(expected.length);
            });
        }
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(collected(second)).toEqual(collected(first));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
