/**
 * rubinstein-bargaining.test.ts - Share invariants, convergence to the closed form.
 */

import { describe, expect, it } from "vitest";
import mod from "./rubinstein-bargaining";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(2);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("RubinsteinBargaining", () => {
    it("keeps the shares nonnegative and summing to one", () => {
        for (const rounds of [1, 2, 5, 8]) {
            const frames = [...mod.run({ rounds, delta1: 0.9, delta2: 0.8 })];
            checkFrames(frames);
            for (const frame of frames) {
                const total = frame.entities.reduce((sum, e) => sum + Number(e.value), 0);
                expect(total).toBeCloseTo(1, 12);
                for (const e of frame.entities) {
                    expect(Number(e.value)).toBeGreaterThanOrEqual(-1e-12);
                    expect(Number(e.value)).toBeLessThanOrEqual(1 + 1e-12);
                }
            }
        }
    });

    it("has the last proposer take the whole pie", () => {
        const frames = [...mod.run({ rounds: 6, delta1: 0.9, delta2: 0.8 })];
        const lastRound = frames.find((f) => f.codeLineNumber === 1)!;
        const max = Math.max(...lastRound.entities.map((e) => Number(e.value)));
        expect(max).toBeCloseTo(1, 12);
    });

    it("converges monotonically to the Rubinstein closed form", () => {
        const d = 0.5;
        const closed = (1 - d) / (1 - d * d);
        let previous = Infinity;
        for (const rounds of [4, 6, 8, 10, 12, 16, 20]) {
            const frames = [...mod.run({ rounds, delta1: d, delta2: d })];
            const gap = Math.abs((frames.at(-1)!.meta["shares"] as number[])[0]! - closed);
            expect(gap).toBeLessThan(previous);
            previous = gap;
        }
        expect(previous).toBeLessThan(1e-3);
    });

    it("references every pseudocode line at the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
