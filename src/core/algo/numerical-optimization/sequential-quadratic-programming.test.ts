/** sequential-quadratic-programming.test.ts - Closest point oracle, KKT residual, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./sequential-quadratic-programming";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(4);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("SequentialQuadraticProgramming", () => {
    const cases = [
        { start: [1, 0], target: [0.3, 0.2] },
        { start: [0, 1], target: [2, -1] },
        { start: [-1, 0], target: [-0.5, 1.5] },
        { start: [0.6, 0.8], target: [1, 1] },
    ];

    it("converges to the closest point on the unit circle", () => {
        for (const input of cases) {
            const frames = [...mod.run({ ...input, iterations: 100 })];
            checkFrames(frames);
            const x = frames[frames.length - 1]!.meta["x"] as number[];
            const norm = Math.hypot(input.target[0]!, input.target[1]!);
            const oracle = [input.target[0]! / norm, input.target[1]! / norm];
            expect(x[0]!).toBeCloseTo(oracle[0]!, 4);
            expect(x[1]!).toBeCloseTo(oracle[1]!, 4);
        }
    });

    it("satisfies the constraint and first-order optimality conditions", () => {
        for (const input of cases) {
            const frames = [...mod.run({ ...input, iterations: 100 })];
            const last = frames[frames.length - 1]!.meta;
            const x = last["x"] as number[];
            expect(Math.abs(x[0]! ** 2 + x[1]! ** 2 - 1)).toBeLessThan(1e-6);
            const gradient = [2 * (x[0]! - input.target[0]!), 2 * (x[1]! - input.target[1]!)];
            const cross = gradient[0]! * x[1]! - gradient[1]! * x[0]!;
            expect(Math.abs(cross)).toBeLessThan(1e-4);
        }
    });

    it("decreases the objective from the starting point", () => {
        for (const input of cases) {
            const frames = [...mod.run({ ...input, iterations: 100 })];
            const first = Number(frames[0]!.meta["objective"]);
            const final = Number(frames[frames.length - 1]!.meta["objective"]);
            expect(final).toBeLessThanOrEqual(first + 1e-12);
        }
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
