/**
 * bradley-terry-model.test.ts - Fixed-point balance equations, normalization,
 * ranking, reversal symmetry, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./bradley-terry-model";
import type { VisualFrame } from "@/types";

const wins = [
    [0, 3, 2, 5],
    [0, 0, 4, 1],
    [0, 0, 0, 3],
    [1, 0, 0, 0],
];

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("BradleyTerryModel", () => {
    it("covers every pseudocode line with valid graph frames", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(4);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(4);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("normalizes the strengths and satisfies the maximum-likelihood balance equations", () => {
        const meta = framesOf(mod.defaultInput).at(-1)?.meta ?? {};
        const strengths = meta["strengths"] as number[];
        expect(strengths.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 12);
        for (let i = 0; i < strengths.length; i += 1) {
            let expected = 0;
            for (let j = 0; j < strengths.length; j += 1) {
                if (i === j) continue;
                const played = (wins[i]?.[j] ?? 0) + (wins[j]?.[i] ?? 0);
                if (played > 0) expected += played / (strengths[i]! + strengths[j]!);
            }
            const totalWins = wins[i]!.reduce((sum, value, j) => sum + (i === j ? 0 : value), 0);
            expect(strengths[i]! * expected).toBeCloseTo(totalWins, 6);
        }
        const ranking = meta["ranking"] as Array<{ name: string }>;
        expect(ranking[0]?.name).toBe("A");
    });

    it("reverses the ranking when every result is reversed", () => {
        const reversed = wins.map((row, i) => row.map((_value, j) => wins[j]?.[i] ?? 0));
        const forward = (framesOf(mod.defaultInput).at(-1)?.meta["ranking"] as Array<{ name: string }>).map((entry) => entry.name);
        const backward = (framesOf({ wins: reversed }).at(-1)?.meta["ranking"] as Array<{ name: string }>).map((entry) => entry.name);
        expect(backward).toEqual([...forward].reverse());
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
