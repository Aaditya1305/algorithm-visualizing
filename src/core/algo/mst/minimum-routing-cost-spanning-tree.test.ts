/**
 * minimum-routing-cost-spanning-tree.test.ts – Independent Prüfer-sequence
 * brute force, tree validity, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-routing-cost-spanning-tree";

type E = [string, string, number];

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Decode a Prüfer sequence into an edge list of vertex indices. */
function pruferTree(sequence: number[], n: number): Array<[number, number]> {
    const degree = new Array<number>(n).fill(1);
    for (const x of sequence) degree[x] = (degree[x] ?? 0) + 1;
    const edges: Array<[number, number]> = [];
    for (const x of sequence) {
        let leaf = 0;
        while ((degree[leaf] ?? 0) !== 1) leaf += 1;
        edges.push([leaf, x]);
        degree[leaf] = 0;
        degree[x] = (degree[x] ?? 0) - 1;
    }
    const remaining: number[] = [];
    for (let i = 0; i < n; i += 1) if (degree[i] === 1) remaining.push(i);
    if (remaining.length === 2) edges.push([remaining[0] as number, remaining[1] as number]);
    return edges;
}

function routingCostOf(vertices: string[], edges: E[], tree: Array<[number, number]>): number | null {
    const weight = new Map<string, number>();
    for (const [u, v, w] of edges) {
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        weight.set(key, Math.min(weight.get(key) ?? Infinity, w));
    }
    const adjacency = new Map<number, Array<[number, number]>>();
    for (const [i, j] of tree) {
        const u = vertices[i] as string;
        const v = vertices[j] as string;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        const w = weight.get(key);
        if (w === undefined) return null;
        const a = adjacency.get(i) ?? [];
        a.push([j, w]);
        adjacency.set(i, a);
        const b = adjacency.get(j) ?? [];
        b.push([i, w]);
        adjacency.set(j, b);
    }
    let total = 0;
    for (let source = 0; source < vertices.length; source += 1) {
        const dist = new Map<number, number>([[source, 0]]);
        const stack = [source];
        while (stack.length > 0) {
            const u = stack.pop() as number;
            for (const [v, w] of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + w);
                    stack.push(v);
                }
            }
        }
        for (let target = source + 1; target < vertices.length; target += 1) {
            if (!dist.has(target)) return null;
            total += dist.get(target) ?? 0;
        }
    }
    return total;
}

function bruteMinRouting(vertices: string[], edges: E[]): number {
    const n = vertices.length;
    let best = Infinity;
    const total = Math.pow(n, Math.max(0, n - 2));
    for (let code = 0; code < total; code += 1) {
        let value = code;
        const sequence: number[] = [];
        for (let i = 0; i < n - 2; i += 1) {
            sequence.push(value % n);
            value = Math.floor(value / n);
        }
        const cost = routingCostOf(vertices, edges, pruferTree(sequence, n));
        if (cost !== null) best = Math.min(best, cost);
    }
    return best;
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

describe("MinimumRoutingCostSpanningTree", () => {
    it("matches Prüfer-sequence brute force on the default graph", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: E[] };
        expect(lastFrame(input).meta.bestCost).toBe(bruteMinRouting(input.vertices, input.edges));
    });

    it("matches Prüfer-sequence brute force on random small graphs", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 6; trial += 1) {
            const n = 4 + Math.floor(rand() * 2);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: E[] = [];
            for (let v = 1; v < n; v += 1) {
                edges.push([`V${Math.floor(rand() * v)}`, `V${v}`, 1 + Math.floor(rand() * 5)]);
            }
            const extra = 1 + Math.floor(rand() * 2);
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`, 1 + Math.floor(rand() * 5)]);
            }
            expect(lastFrame({ vertices, edges }).meta.bestCost).toBe(
                bruteMinRouting(vertices, edges),
            );
        }
    });

    it("returns a spanning tree whose cost matches the report", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: E[] };
        const meta = lastFrame(input).meta;
        const tree = meta.bestTree as number[];
        expect(tree).toHaveLength(input.vertices.length - 1);
        const cost = routingCostOf(
            input.vertices,
            input.edges,
            tree.map((i) => {
                const [u, v] = input.edges[i] as E;
                return [input.vertices.indexOf(u), input.vertices.indexOf(v)] as [number, number];
            }),
        );
        expect(cost).toBe(meta.bestCost);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(6);
            expect(frame.edges).toHaveLength(8);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(20000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
