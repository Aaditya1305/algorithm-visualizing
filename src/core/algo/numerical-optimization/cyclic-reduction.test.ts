/**
 * cyclic-reduction.test.ts - Thomas reference, residual, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./cyclic-reduction";
import type { VisualFrame } from "@/types";

/** Independent reference: the Thomas algorithm on the same Poisson system. */
function thomas(n: number): number[] {
    const a = (i: number): number => (i > 0 ? -1 : 0);
    const c = (i: number): number => (i < n - 1 ? -1 : 0);
    const b = 2;
    const d = 1;
    const cp = new Array<number>(n).fill(0);
    const dp = new Array<number>(n).fill(0);
    cp[0] = c(0) / b;
    dp[0] = d / b;
    for (let i = 1; i < n; i += 1) {
        const denom = b - a(i) * cp[i - 1]!;
        cp[i] = c(i) / denom;
        dp[i] = (d - a(i) * dp[i - 1]!) / denom;
    }
    const x = new Array<number>(n).fill(0);
    x[n - 1] = dp[n - 1]!;
    for (let i = n - 2; i >= 0; i -= 1) x[i] = dp[i]! - cp[i]! * x[i + 1]!;
    return x;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(5);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(n * 4);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("CyclicReduction", () => {
    it("solves the system as accurately as the Thomas reference", () => {
        for (const n of [3, 4, 7, 8, 15]) {
            const frames = [...mod.run({ n })];
            checkFrames(frames, n);
            const final = frames.at(-1)!;
            const solution = final.meta["solution"] as number[];
            const reference = thomas(n);
            for (let i = 0; i < n; i += 1) {
                expect(solution[i]).toBeCloseTo(reference[i]!, 9);
            }
            expect(Number(final.meta["residual"])).toBeLessThan(1e-9);
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) {
            expect(used.has(i)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run({ n: 7 })];
        const second = [...mod.run({ n: 7 })];
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
    });
});
