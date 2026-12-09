/** Brute-force path count, frame shape, determinism, and termination for Motzkin numbers. */
import { describe, expect, it } from "vitest";
import mod from "./motzkin-numbers";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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

/** Count height-nonnegative paths of length n with flat, up, and down steps. */
function brute(n: number): number {
    let total = 0;
    const walk = (pos: number, height: number): void => {
        if (pos === n) {
            if (height === 0) total += 1;
            return;
        }
        walk(pos + 1, height);
        walk(pos + 1, height + 1);
        if (height > 0) walk(pos + 1, height - 1);
    };
    walk(0, 0);
    return total;
}

describe("Motzkin Numbers", () => {
    it("matches brute-force path counts for small n", () => {
        for (let n = 0; n <= 8; n += 1) {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n >= 1);
            const final = frames[frames.length - 1]?.meta;
            const values = final?.["motzkin"] as number[];
            expect(values[n]).toBe(brute(n));
        }
    });

    it("produces the known Motzkin sequence", () => {
        const frames = [...mod.run({ n: 10 })];
        expect(frames[frames.length - 1]?.meta["motzkin"]).toEqual([1, 1, 2, 4, 9, 21, 51, 127, 323, 835, 2188]);
    });

    it("satisfies the closed recurrence", () => {
        const frames = [...mod.run({ n: 12 })];
        const m = frames[frames.length - 1]?.meta["motzkin"] as number[];
        for (let n = 2; n < m.length; n += 1) {
            const lhs = (n + 2) * (m[n] as number);
            const rhs = (2 * n + 1) * (m[n - 1] as number) + (3 * n - 3) * (m[n - 2] as number);
            expect(lhs).toBe(rhs);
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
