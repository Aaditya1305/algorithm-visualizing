/**
 * count-topological-sorts.test.ts – Permutation brute force, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./count-topological-sorts";
import type { VisualFrame } from "@/types";

type Edge = [number, number];

function bruteForce(n: number, edges: Edge[]): number {
    const order = Array.from({ length: n }, (_, i) => i);
    let count = 0;
    const permute = (start: number): void => {
        if (start === n) {
            const place = new Array<number>(n).fill(0);
            order.forEach((vertex, index) => {
                place[vertex] = index;
            });
            if (edges.every(([u, v]) => (place[u] ?? 0) < (place[v] ?? 0))) count += 1;
            return;
        }
        for (let i = start; i < n; i += 1) {
            [order[start], order[i]] = [order[i] ?? 0, order[start] ?? 0];
            permute(start + 1);
            [order[start], order[i]] = [order[i] ?? 0, order[start] ?? 0];
        }
    };
    permute(0);
    return count;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("CountingTopologicalOrders", () => {
    it("matches permutation brute force on the default DAG", () => {
        const input = mod.defaultInput as { n: number; edges: Edge[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.n);
        expect(frames[frames.length - 1]?.meta["ways"]).toBe(bruteForce(input.n, input.edges));
    });

    it("matches brute force on several small DAGs and reports zero for a cycle", () => {
        const cases: Array<{ n: number; edges: Edge[] }> = [
            { n: 4, edges: [] },
            { n: 4, edges: [[0, 1], [1, 2], [2, 3]] },
            { n: 5, edges: [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4]] },
            { n: 3, edges: [[0, 1], [1, 2], [2, 0]] },
            { n: 6, edges: [[0, 3], [1, 3], [2, 4], [3, 4], [4, 5]] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames, input.n);
            expect(frames[frames.length - 1]?.meta["ways"]).toBe(bruteForce(input.n, input.edges));
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => frame.meta["ways"])).toEqual(second.map((frame) => frame.meta["ways"]));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
