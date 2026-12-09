/**
 * hypergradient-descent.test.ts - Closed-form check for a constant step size,
 * the hypergradient sign rule, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod, { hypergradientHistory } from "./hypergradient-descent";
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

describe("Hypergradient Descent", () => {
    it("matches the geometric closed form when beta is zero", () => {
        const w0 = 7;
        const target = 1;
        const eta0 = 0.1;
        const steps = 6;
        const history = hypergradientHistory({ w0, target, eta0, beta: 0, steps, etaMax: 10 });
        const last = history[history.length - 1];
        expect(last?.w).toBeCloseTo(target + (1 - eta0) ** steps * (w0 - target), 10);
        history.forEach((row) => expect(row.eta).toBeCloseTo(eta0, 12));
    });

    it("raises eta on agreeing gradients and lowers it on disagreeing ones", () => {
        const history = hypergradientHistory({ w0: 8, target: 0, eta0: 0.1, beta: 0.05, steps: 10, etaMax: 10 });
        for (let i = 1; i < history.length; i += 1) {
            const row = history[i];
            const prev = history[i - 1];
            if (!row || !prev || row.clamped) continue;
            const product = row.gradient * prev.gradient;
            if (product > 0) expect(row.eta).toBeGreaterThan(prev.eta);
            else if (product < 0) expect(row.eta).toBeLessThan(prev.eta);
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
