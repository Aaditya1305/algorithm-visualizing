/**
 * neighbor-joining.test.ts – Additive-metric recovery, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./neighbor-joining";

type Step = { to: string; length: number };

function adjacencyOf(frame: VisualFrame): Map<string, Step[]> {
    const adjacency = new Map<string, Step[]>();
    for (const edge of frame.edges) {
        const length = Number(edge.label);
        adjacency.set(edge.sourceId, [...(adjacency.get(edge.sourceId) ?? []), { to: edge.targetId, length }]);
        adjacency.set(edge.targetId, [...(adjacency.get(edge.targetId) ?? []), { to: edge.sourceId, length }]);
    }
    return adjacency;
}

function pathLength(adjacency: Map<string, Step[]>, from: string, to: string): number {
    const stack: Array<{ node: string; distance: number; seen: Set<string> }> = [
        { node: from, distance: 0, seen: new Set([from]) },
    ];
    while (stack.length > 0) {
        const { node, distance, seen } = stack.pop() as { node: string; distance: number; seen: Set<string> };
        if (node === to) {
            return distance;
        }
        for (const step of adjacency.get(node) ?? []) {
            if (!seen.has(step.to)) {
                const next = new Set(seen);
                next.add(step.to);
                stack.push({ node: step.to, distance: distance + step.length, seen: next });
            }
        }
    }
    return Number.POSITIVE_INFINITY;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Neighbor Joining", () => {
    it("recovers every distance of the default additive matrix", () => {
        const input = mod.defaultInput as { taxa: string[]; matrix: number[][] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        const n = input.taxa.length;
        expect(final.entities.length).toBe(2 * n - 1);
        expect(final.edges.length).toBe(2 * n - 2);
        const adjacency = adjacencyOf(final);
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                const got = pathLength(adjacency, `node-${input.taxa[i]}`, `node-${input.taxa[j]}`);
                expect(got).toBeCloseTo(input.matrix[i]?.[j] ?? 0, 6);
            }
        }
    });

    it("recovers a random additive metric", () => {
        let seed = 21;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        const n = 5;
        const taxa = Array.from({ length: n }, (_, i) => `t${i}`);
        // Build a random tree with positive edge lengths, then read distances.
        const parent: number[] = [-1];
        for (let i = 1; i < n; i += 1) {
            parent[i] = Math.floor(rand() * i);
        }
        const depth = new Array<number>(n).fill(0);
        for (let i = 1; i < n; i += 1) {
            depth[i] = depth[parent[i] as number] + 1 + Math.floor(rand() * 4);
        }
        const ancestors = (v: number): number[] => {
            const chain = [v];
            while (parent[chain[chain.length - 1] as number] !== -1) {
                chain.push(parent[chain[chain.length - 1] as number] as number);
            }
            return chain;
        };
        const matrix = Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => {
                const chainA = ancestors(i);
                const chainB = ancestors(j);
                const lca = chainA.find((v) => chainB.includes(v)) ?? 0;
                return depth[i] + depth[j] - 2 * depth[lca];
            }),
        );
        const frames = [...mod.run({ taxa, matrix })];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        const adjacency = adjacencyOf(final);
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                expect(pathLength(adjacency, `node-${taxa[i]}`, `node-${taxa[j]}`)).toBeCloseTo(
                    matrix[i]?.[j] ?? 0,
                    6,
                );
            }
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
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
