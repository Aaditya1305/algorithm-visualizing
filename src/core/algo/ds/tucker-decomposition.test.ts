/**
 * tucker-decomposition.test.ts - Independent triple-sum reference, frame shape
 * checks, storage accounting, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tucker-decomposition";
import type { VisualFrame } from "@/types";

function reference(core: number[][][], A: number[][], B: number[][], C: number[][]): number[][][] {
    const r1 = core.length;
    const r2 = core[0]?.length ?? 0;
    const r3 = core[0]?.[0]?.length ?? 0;
    return Array.from({ length: A.length }, (_, i) =>
        Array.from({ length: B.length }, (_, j) =>
            Array.from({ length: C.length }, (_, k) => {
                let sum = 0;
                for (let a = 0; a < r1; a += 1) {
                    for (let b = 0; b < r2; b += 1) {
                        for (let c = 0; c < r3; c += 1) {
                            sum +=
                                (core[a]?.[b]?.[c] ?? 0) *
                                (A[i]?.[a] ?? 0) *
                                (B[j]?.[b] ?? 0) *
                                (C[k]?.[c] ?? 0);
                        }
                    }
                }
                return sum;
            }),
        ),
    );
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(Array.isArray(frame.meta["shape"])).toBe(true);
    });
}

describe("Tucker Tensor Decomposition", () => {
    it("matches a triple-sum reference on the default input", () => {
        const input = mod.defaultInput as { core: number[][][]; factors: number[][][] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        const want = reference(input.core, input.factors[0] ?? [], input.factors[1] ?? [], input.factors[2] ?? []);
        expect(last?.["tensor"]).toEqual(want);
        const [A, B, C] = input.factors;
        const storage =
            input.core.length * (input.core[0]?.length ?? 0) * (input.core[0]?.[0]?.length ?? 0) +
            (A?.length ?? 0) * input.core.length +
            (B?.length ?? 0) * (input.core[0]?.length ?? 0) +
            (C?.length ?? 0) * (input.core[0]?.[0]?.length ?? 0);
        expect(last?.["storage"]).toBe(storage);
        expect(last?.["denseStorage"]).toBe((A?.length ?? 0) * (B?.length ?? 0) * (C?.length ?? 0));
    });

    it("handles rank-one and rectangular cases and an original tensor", () => {
        const cases: Array<{ core: number[][][]; factors: number[][][]; original?: number[][][] }> = [
            { core: [[[2]]], factors: [[[3]], [[4]], [[5]]] },
            {
                core: [
                    [[1, 2], [0, 1]],
                    [[3, 0], [1, -1]],
                ],
                factors: [
                    [[1, 2], [0, 1]],
                    [[2, -1]],
                    [[1, 0], [0, 1], [2, 2]],
                ],
            },
            {
                core: [[[1]], [[2]]],
                factors: [[[1], [1]], [[1]], [[3]]],
                original: [[[3]], [[6]]],
            },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            const want = reference(c.core, c.factors[0] ?? [], c.factors[1] ?? [], c.factors[2] ?? []);
            expect(last?.["tensor"]).toEqual(want);
            if (c.original) {
                let error = 0;
                want.forEach((plane, i) =>
                    plane.forEach((row, j) =>
                        row.forEach((value, k) => {
                            const diff = value - (c.original?.[i]?.[j]?.[k] ?? 0);
                            error += diff * diff;
                        }),
                    ),
                );
                expect(last?.["error"]).toBe(error);
            }
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
