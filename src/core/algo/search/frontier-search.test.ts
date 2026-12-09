/**
 * frontier-search.test.ts – Property tests for Frontier Search.
 */

import { describe, expect, it } from "vitest";
import mod, { frontierSearch, type WeightedAdjacency } from "./frontier-search";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function dijkstra(adj: WeightedAdjacency, start: string, goal: string): number {
    const dist = new Map<string, number>([[start, 0]]);
    const done = new Set<string>();
    for (;;) {
        let vertex: string | undefined;
        let best = Infinity;
        for (const [label, value] of dist) {
            if (!done.has(label) && value < best) {
                vertex = label;
                best = value;
            }
        }
        if (vertex === undefined) break;
        done.add(vertex);
        for (const [neighbor, weight] of adj[vertex] ?? []) {
            dist.set(neighbor, Math.min(dist.get(neighbor) ?? Infinity, best + weight));
        }
    }
    return dist.get(goal) ?? Infinity;
}

function pathCost(adj: WeightedAdjacency, path: string[]): number {
    let total = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const weights = (adj[path[i] as string] ?? [])
            .filter(([neighbor]) => neighbor === path[i + 1])
            .map(([, weight]) => weight);
        if (weights.length === 0) return Infinity;
        total += Math.min(...weights);
    }
    return total;
}

describe("Frontier Search", () => {
    it("matches Dijkstra on seeded random graphs", () => {
        const rng = mulberry32(19);
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 2 + Math.floor(rng() * 5);
            const labels = Array.from({ length: n }, (_, index) => `v${index}`);
            const adj: WeightedAdjacency = Object.fromEntries(labels.map((label) => [label, []]));
            for (let i = 1; i < n; i += 1) {
                const parent = labels[Math.floor(rng() * i)] as string;
                const child = labels[i] as string;
                const weight = 1 + Math.floor(rng() * 9);
                adj[parent]?.push([child, weight]);
                adj[child]?.push([parent, weight]);
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rng() < 0.3) {
                        const weight = 1 + Math.floor(rng() * 9);
                        adj[labels[i] as string]?.push([labels[j] as string, weight]);
                        adj[labels[j] as string]?.push([labels[i] as string, weight]);
                    }
                }
            }
            const start = labels[0] as string;
            const goal = labels[n - 1] as string;
            const expected = dijkstra(adj, start, goal);
            const result = frontierSearch(adj, start, goal);
            expect(result.found).toBe(true);
            expect(result.cost).toBe(expected);
            expect(pathCost(adj, result.path)).toBe(expected);
        }
    });

    it("reports an unreachable goal", () => {
        const adj: WeightedAdjacency = { a: [["b", 1]], b: [["a", 1]], z: [] };
        const result = frontierSearch(adj, "a", "z");
        expect(result.found).toBe(false);
        expect(result.path).toEqual([]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(2000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
