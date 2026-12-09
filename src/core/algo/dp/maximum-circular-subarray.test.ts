/**
 * maximum-circular-subarray.test.ts – Brute-force ring sums, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./maximum-circular-subarray";
import type { VisualFrame } from "@/types";

function bruteForce(arr: number[]): number {
    const n = arr.length;
    let best = -Infinity;
    for (let start = 0; start < n; start += 1) {
        let sum = 0;
        for (let len = 1; len <= n; len += 1) {
            sum += arr[(start + len - 1) % n] ?? 0;
            best = Math.max(best, sum);
        }
    }
    return n === 0 ? 0 : best;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MaximumCircularSubarray", () => {
    it("matches brute force on the default ring", () => {
        const arr = (mod.defaultInput as { array: number[] }).array;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, arr.length);
        expect(frames[frames.length - 1]?.meta["answer"]).toBe(bruteForce(arr));
    });

    it("matches brute force on small rings including all-negative input", () => {
        const cases: number[][] = [
            [1, 2, 3],
            [-1, -2, -3],
            [8, -1, 3, -2, 4],
            [0, 0, 0],
            [-5, 4, -3, 2],
            [3],
        ];
        for (const arr of cases) {
            const frames = [...mod.run({ array: arr })];
            checkFrames(frames, arr.length);
            expect(frames[frames.length - 1]?.meta["answer"]).toBe(bruteForce(arr));
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => frame.meta["answer"] ?? null)).toEqual(
            second.map((frame) => frame.meta["answer"] ?? null),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
