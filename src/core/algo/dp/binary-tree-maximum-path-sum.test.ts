/**
 * binary-tree-maximum-path-sum.test.ts – All-pairs path-sum cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./binary-tree-maximum-path-sum";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Maximum path sum by enumerating every start node and BFS-ing every path. */
function brute(raw: unknown[]): number {
    const values = new Map<number, number>();
    for (let i = 0; i < raw.length; i += 1) {
        const value = raw[i];
        if (value !== null && value !== undefined) {
            values.set(i, Number(value));
        }
    }
    const adjacency = new Map<number, number[]>();
    for (const index of values.keys()) {
        adjacency.set(index, []);
    }
    for (const index of values.keys()) {
        if (index === 0) {
            continue;
        }
        const parent = Math.floor((index - 1) / 2);
        if (!values.has(parent)) {
            continue;
        }
        adjacency.get(parent)?.push(index);
        adjacency.get(index)?.push(parent);
    }

    let best = Number.NEGATIVE_INFINITY;
    for (const start of values.keys()) {
        const sum = new Map<number, number>([[start, values.get(start) as number]]);
        const queue = [start];
        while (queue.length > 0) {
            const node = queue.shift() as number;
            for (const neighbor of adjacency.get(node) ?? []) {
                if (!sum.has(neighbor)) {
                    sum.set(neighbor, (sum.get(node) as number) + (values.get(neighbor) as number));
                    queue.push(neighbor);
                }
            }
        }
        for (const value of sum.values()) {
            best = Math.max(best, value);
        }
    }
    return best;
}

function answer(tree: unknown[]): number {
    const frames = collect({ tree });
    return Number(frames[frames.length - 1]?.meta["answer"]);
}

describe("BinaryTreeMaximumPathSum", () => {
    it("matches an all-pairs path enumeration", () => {
        const cases: unknown[][] = [
            [-10, 9, 20, null, null, 15, 7],
            [1, 2, 3],
            [-3],
            [2, -1, 3],
            [5, 4, 8, 11, null, 13, 4, 7, 2, null, null, null, 1],
            [-5, -2, -9],
            [1, null, 2, 3],
        ];
        for (const tree of cases) {
            expect(answer(tree)).toBe(brute(tree));
        }
    });

    it("keeps the best single node when every value is negative", () => {
        expect(answer([-5, -2, -9])).toBe(-2);
    });

    it("emits well-formed tree frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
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
