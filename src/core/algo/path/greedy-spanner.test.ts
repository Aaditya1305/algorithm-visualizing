/**
 * greedy-spanner.test.ts – Stretch guarantee and subgraph property.
 */

import { describe, expect, it } from "vitest";
import mod, { greedySpanner } from "./greedy-spanner";

const EDGES: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["C", "D", 1],
    ["B", "C", 2],
    ["D", "E", 2],
    ["A", "C", 4],
    ["B", "D", 5],
    ["A", "D", 5],
    ["B", "E", 6],
    ["A", "E", 6],
    ["C", "E", 5],
];
const NODES = ["A", "B", "C", "D", "E"];

describe("Greedy t-Spanner", () => {
    it("verifies the stretch factor and keeps a strict subgraph", () => {
        const { spanner, verified } = greedySpanner(NODES, EDGES, 2);
        expect(verified).toBe(true);
        expect(spanner.length).toBeGreaterThan(0);
        expect(spanner.length).toBeLessThan(EDGES.length);
        for (const { u, v, w } of spanner) {
            expect(EDGES.some(([a, b, c]) => (a === u && b === v && c === w) || (a === v && b === u && c === w))).toBe(true);
        }
    });

    it("preserves every pairwise distance within factor t", () => {
        const t = 2;
        const { spanner } = greedySpanner(NODES, EDGES, t);
        const sparse = spanner.map(({ u, v, w }) => [u, v, w] as [string, string, number]);
        for (const source of NODES) {
            const original = distancesFrom(EDGES, source);
            const sparseDist = distancesFrom(sparse, source);
            for (const target of NODES) {
                const o = original.get(target) as number;
                if (o === Infinity) continue;
                expect(sparseDist.get(target) as number).toBeLessThanOrEqual(t * o + 1e-9);
            }
        }
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(5);
            expect(frame.edges).toHaveLength(10);
            expect(frame.description.length).toBeGreaterThan(0);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});

function distancesFrom(edges: Array<[string, string, number]>, source: string): Map<string, number> {
    const dist = new Map<string, number>(NODES.map((n) => [n, Infinity]));
    const done = new Set<string>();
    dist.set(source, 0);
    while (done.size < NODES.length) {
        let u: string | null = null;
        let best = Infinity;
        for (const n of NODES) {
            if (!done.has(n) && (dist.get(n) as number) < best) {
                best = dist.get(n) as number;
                u = n;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [a, b, w] of edges) {
            if (a === u && (dist.get(u) as number) + w < (dist.get(b) as number)) {
                dist.set(b, (dist.get(u) as number) + w);
            } else if (b === u && (dist.get(u) as number) + w < (dist.get(a) as number)) {
                dist.set(a, (dist.get(u) as number) + w);
            }
        }
    }
    return dist;
}
