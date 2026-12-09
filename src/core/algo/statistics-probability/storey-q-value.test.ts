/**
 * storey-q-value.test.ts - Independent q-value recomputation, monotonicity,
 * pi0 bounds, no rejections under a uniform sample, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./storey-q-value";
import type { VisualFrame } from "@/types";

const pValues = [
    0.001, 0.008, 0.039, 0.041, 0.042, 0.06, 0.074, 0.205, 0.212, 0.216,
    0.222, 0.251, 0.269, 0.275, 0.34, 0.35, 0.4, 0.45, 0.6, 0.9,
];

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(values: number[], lambda: number): { pi0: number; q: number[] } {
    const sorted = [...values].sort((a, b) => a - b);
    const m = sorted.length;
    const above = sorted.filter((value) => value > lambda).length;
    const pi0 = Math.min(1, above / (m * (1 - lambda)));
    const raw = sorted.map((value, index) => (pi0 * m * value) / (index + 1));
    const q = new Array(m).fill(Infinity) as number[];
    for (let j = m - 1; j >= 0; j -= 1) {
        q[j] = Math.min(raw[j] ?? Infinity, j + 1 < m ? (q[j + 1] ?? Infinity) : Infinity);
    }
    return { pi0, q };
}

describe("StoreyQValue", () => {
    it("covers every pseudocode line with valid bars", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBe(pValues.length);
            expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
            expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(pValues.length);
            expect(frame.edges).toEqual([]);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("recomputes pi0 and the q-values independently", () => {
        const lambda = 0.5;
        const meta = framesOf({ pValues, lambda }).at(-1)?.meta ?? {};
        const expected = reference(pValues, lambda);
        expect(Number(meta["pi0"])).toBeCloseTo(expected.pi0, 12);
        expect(Number(meta["pi0"])).toBeGreaterThanOrEqual(0);
        expect(Number(meta["pi0"])).toBeLessThanOrEqual(1);
        const q = meta["qValues"] as number[];
        expect(q.length).toBe(pValues.length);
        for (let j = 0; j < q.length; j += 1) {
            expect(q[j]!).toBeCloseTo(expected.q[j]!, 12);
            if (j + 1 < q.length) expect(q[j]!).toBeLessThanOrEqual(q[j + 1]! + 1e-12);
        }
    });

    it("makes no discoveries when every p-value is large", () => {
        const uniform = Array.from({ length: 20 }, () => 0.9);
        const meta = framesOf({ pValues: uniform, lambda: 0.5, alpha: 0.1 }).at(-1)?.meta ?? {};
        expect(Number(meta["pi0"])).toBeCloseTo(1, 12);
        expect(Number(meta["rejectedCount"])).toBe(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
