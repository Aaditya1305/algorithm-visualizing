/**
 * exponential-tree.test.ts – Property checks for the exponential tree.
 *
 * Every reported membership, predecessor, and successor is compared with a
 * sorted array reference that applies the same inserts and deletes.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./exponential-tree";

const input = mod.defaultInput as { insert: number[]; remove: number[]; queries: number[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function reference(): number[] {
    const set = new Set<number>();
    for (const key of input.insert) {
        set.add(key);
    }
    for (const key of input.remove) {
        set.delete(key);
    }
    return [...set].sort((a, b) => a - b);
}

function floor(sorted: number[], key: number): number | null {
    let answer: number | null = null;
    for (const value of sorted) {
        if (value <= key) {
            answer = value;
        }
    }
    return answer;
}

function ceil(sorted: number[], key: number): number | null {
    for (const value of sorted) {
        if (value >= key) {
            return value;
        }
    }
    return null;
}

describe("ExponentialTree", () => {
    it("matches a sorted array for contains, predecessor, and successor", () => {
        const sorted = reference();
        const frames = drain();
        const queries = frames.filter((frame) => frame.meta.query !== undefined);
        expect(queries.length).toBeGreaterThan(0);
        for (const frame of queries) {
            const key = Number(frame.meta.query);
            if (frame.meta.member !== undefined) {
                expect(frame.meta.member).toBe(sorted.includes(key));
            }
            if (frame.meta.predecessor !== undefined) {
                expect(frame.meta.predecessor).toBe(floor(sorted, key));
            }
            if (frame.meta.successor !== undefined) {
                expect(frame.meta.successor).toBe(ceil(sorted, key));
            }
        }
        expect(frames.at(-1)?.meta.finalKeys).toEqual(sorted);
    });

    it("handles a second input", () => {
        const frames = drain({ insert: [7, 7, 0, 64], remove: [0], queries: [7, 63, 64, 65] });
        const sorted = [7, 64];
        for (const frame of frames.filter((item) => item.meta.query !== undefined)) {
            const key = Number(frame.meta.query);
            if (frame.meta.member !== undefined) {
                expect(frame.meta.member).toBe(sorted.includes(key));
            }
            if (frame.meta.predecessor !== undefined) {
                expect(frame.meta.predecessor).toBe(floor(sorted, key));
            }
            if (frame.meta.successor !== undefined) {
                expect(frame.meta.successor).toBe(ceil(sorted, key));
            }
        }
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
