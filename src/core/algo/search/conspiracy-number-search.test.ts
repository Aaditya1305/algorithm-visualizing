/**
 * conspiracy-number-search.test.ts – Minimax bracket tests.
 *
 * The oracle is a plain recursive minimax over the full tree. Every frame's
 * bounds must bracket it, and the final reported value must equal it.
 */

import { describe, expect, it } from "vitest";
import conspiracyNumberSearch from "./conspiracy-number-search";

function drain(input: unknown) {
    return [...conspiracyNumberSearch.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function oracle(values: number[]): number {
    const leafCount = values.length;
    const solve = (node: number): number => {
        if (node >= leafCount - 1) {
            return values[node - (leafCount - 1)] as number;
        }
        const a = solve(2 * node + 1);
        const b = solve(2 * node + 2);
        return Math.floor(Math.log2(node + 1)) % 2 === 0 ? Math.max(a, b) : Math.min(a, b);
    };
    return solve(0);
}

describe("ConspiracyNumberSearch", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(conspiracyNumberSearch.defaultInput);
        const pseudo = conspiracyNumberSearch.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("tree");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(conspiracyNumberSearch.defaultInput);
        const second = drain(conspiracyNumberSearch.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("keeps every frame's bounds around the true minimax value", () => {
        const cases = [
            [3, 1, 4, 1, 5, 9, 2, 6],
            [7, 7, 7, 7],
            [2, 8, 1, 4],
            [9, 1, 8, 2, 7, 3, 6, 4],
        ];

        for (const leaves of cases) {
            const truth = oracle(leaves);
            const frames = drain({ leaves });
            for (const frame of frames) {
                expect(frame.meta.alpha as number).toBeLessThanOrEqual(truth);
                expect(frame.meta.beta as number).toBeGreaterThanOrEqual(truth);
            }
            const last = frames.at(-1);
            expect(last?.meta.value).toBe(truth);
            expect(last?.meta.alpha).toBe(truth);
            expect(last?.meta.beta).toBe(truth);
        }
    });
});
