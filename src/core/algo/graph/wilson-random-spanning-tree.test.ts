/**
 * wilson-random-spanning-tree.test.ts - Spanning-tree property check,
 * determinism for a fixed seed, frame shape, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./wilson-random-spanning-tree";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function isSpanningTree(vertices: string[], edges: string[]): boolean {
    if (edges.length !== vertices.length - 1) return false;
    const parent = new Map<string, string>(vertices.map((vertex) => [vertex, vertex]));
    const find = (vertex: string): string => {
        let root = vertex;
        while (parent.get(root) !== root) root = parent.get(root) ?? root;
        return root;
    };
    for (const edge of edges) {
        const [a, b] = edge.split("-");
        if (a === undefined || b === undefined) return false;
        if (!parent.has(a) || !parent.has(b)) return false;
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) return false;
        parent.set(ra, rb);
    }
    const roots = new Set(vertices.map((vertex) => find(vertex)));
    return roots.size === 1;
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { adjacency: Adj }).adjacency,
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
];

describe("Wilson Random Spanning Tree", () => {
    it("always produces a spanning tree for several seeds", () => {
        for (const adjacency of GRAPHS) {
            const vertices = Object.keys(adjacency).sort();
            for (const seed of [1, 7, 12345]) {
                const frames = [...mod.run({ adjacency, root: vertices[0], seed })];
                checkFrames(frames);
                const meta = frames[frames.length - 1]?.meta;
                const treeEdges = (meta?.["treeEdges"] as string[]) ?? [];
                expect(isSpanningTree(vertices, treeEdges)).toBe(true);
            }
        }
    });

    it("is deterministic for a fixed seed and terminates", () => {
        const first = [...mod.run({ ...(mod.defaultInput as object), seed: 99 })];
        const second = [...mod.run({ ...(mod.defaultInput as object), seed: 99 })];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
