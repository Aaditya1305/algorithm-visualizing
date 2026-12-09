/**
 * braun-tree.test.ts – Property checks for the Braun tree.
 *
 * The generator is treated as a black box: the list it reports in `meta` is
 * compared with a naive JavaScript array that applies the same cons / tail
 * operations, and every index query is checked against that array.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./braun-tree";

const input = mod.defaultInput as { values: number[]; queries: number[]; tails: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

/** Naive reference: cons is unshift, tail is shift. */
function reference(): number[] {
    // values were consed in order, so the logical list is the reverse.
    const logical = [...input.values].reverse();
    for (let i = 0; i < input.tails; i += 1) {
        logical.shift();
    }
    return logical;
}

describe("BraunTree", () => {
    it("matches a naive array for cons, tail, and index", () => {
        const frames = drain();
        const expected = reference();
        const last = frames.at(-1);
        expect(last?.meta.finalList).toEqual(expected);

        const reported = frames
            .filter((frame) => frame.meta.query !== undefined && frame.meta.result !== undefined)
            .map((frame) => ({ query: Number(frame.meta.query), result: frame.meta.result }));
        expect(reported.length).toBeGreaterThan(0);
        for (const { query, result } of reported) {
            expect(result).toBe(query >= 0 && query < expected.length ? expected[query] : null);
        }
    });

    it("handles an empty tree and out-of-range indexes", () => {
        const frames = drain({ values: [], queries: [0, 2], tails: 0 });
        expect(frames.at(-1)?.meta.finalList).toEqual([]);
        const results = frames
            .filter((frame) => frame.meta.query !== undefined && frame.meta.result !== undefined)
            .map((frame) => frame.meta.result);
        expect(results).toEqual([null, null]);
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
