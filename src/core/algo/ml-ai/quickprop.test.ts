/**
 * quickprop.test.ts - Secant exactness on a quadratic, momentum recurrence,
 * frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { quickpropHistory } from "./quickprop";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const lineCount = mod.pseudocode?.length ?? 0;
    const usedLines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lineCount);
        usedLines.add(frame.codeLineNumber as number);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
    });
    for (let line = 0; line < lineCount; line += 1) {
        expect(usedLines.has(line)).toBe(true);
    }
}

describe("Quickprop Optimizer", () => {
    it("takes an exact Newton step at the sign change on a quadratic", () => {
        const history = quickpropHistory({ w0: 6, target: 2, maxGrowth: 1e6, steps: 20, eta: 0.1, mu: 0.8 });
        const secant = history.filter((row) => row.branch === "secant" && !row.clamped);
        expect(secant.length).toBeGreaterThan(0);
        const first = secant[0];
        expect(first?.w).toBeCloseTo(2, 8);
        expect(history[history.length - 1]?.loss).toBeLessThan(history[0]?.loss ?? Infinity);
    });

    it("follows the momentum recurrence when it is not clamped", () => {
        const eta = 0.1;
        const mu = 0.8;
        const target = 0;
        const history = quickpropHistory({ w0: 6, target, eta, mu, maxGrowth: 1e6, steps: 10 });
        for (let i = 1; i < history.length; i += 1) {
            const row = history[i];
            const prev = history[i - 1];
            if (!row || !prev || row.branch !== "momentum" || row.clamped) continue;
            expect(row.delta).toBeCloseTo(mu * prev.delta - eta * (prev.w - target), 10);
        }
    });

    it("renders valid frames, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(JSON.stringify(frames)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) void _frame;
        expect(generator.next().done).toBe(true);
    });
});
