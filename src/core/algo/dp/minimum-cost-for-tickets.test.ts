/**
 * minimum-cost-for-tickets.test.ts – Exhaustive pass-choice cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-cost-for-tickets";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/**
 * Try every pass choice for every travel day. A choice only matters when the
 * day is not already covered by an earlier pass.
 */
function brute(days: number[], costs: number[]): number {
    const sorted = [...new Set(days)].sort((a, b) => a - b);
    const spans = [1, 7, 30];
    let best = Number.POSITIVE_INFINITY;
    const total = 3 ** sorted.length;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        let cost = 0;
        let coveredUntil = 0;
        for (const day of sorted) {
            const choice = rest % 3;
            rest = Math.floor(rest / 3);
            if (day < coveredUntil) {
                continue;
            }
            cost += costs[choice] as number;
            coveredUntil = day + (spans[choice] as number);
        }
        best = Math.min(best, cost);
    }
    return best;
}

function answer(days: number[], costs: number[]): number {
    const frames = collect({ days, costs });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("MinimumCostForTickets", () => {
    it("matches exhaustive pass-choice enumeration", () => {
        const cases: Array<[number[], number[]]> = [
            [[1, 4, 6, 7, 8, 20], [2, 7, 15]],
            [[1, 2, 3, 4, 5], [2, 7, 15]],
            [[1], [2, 7, 15]],
            [[1, 30], [2, 7, 15]],
            [[1, 29, 30, 31], [2, 7, 15]],
            [[1, 5, 9, 13, 17], [3, 8, 20]],
            [[2, 3, 5, 11, 19, 23, 29], [4, 9, 25]],
        ];
        for (const [days, costs] of cases) {
            expect(answer(days, costs)).toBe(brute(days, costs));
        }
    });

    it("handles an empty travel calendar", () => {
        expect(answer([], [2, 7, 15])).toBe(0);
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
