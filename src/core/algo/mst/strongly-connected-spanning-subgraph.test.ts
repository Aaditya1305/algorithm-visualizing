/**
 * strongly-connected-spanning-subgraph.test.ts – Property checks.
 *
 * Verifies strong connectivity of the returned edge set and compares its size
 * against the brute-force optimum on tiny digraphs (ratio at most 2).
 */

import { describe, expect, it } from "vitest";
import scss from "./strongly-connected-spanning-subgraph";

function collect(input: unknown) {
    return [...scss.run(input)];
}

function stronglyConnected(vertices: string[], edges: Array<[string, string]>): boolean {
    const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const rev = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [u, v] of edges) {
        adj.get(u)?.push(v);
        rev.get(v)?.push(u);
    }
    const reachesAll = (graph: Map<string, string[]>): boolean => {
        const root = vertices[0] ?? "";
        const seen = new Set([root]);
        const queue = [root];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] ?? root;
            for (const v of graph.get(u) ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        return seen.size === vertices.length;
    };
    return reachesAll(adj) && reachesAll(rev);
}

function bruteForceOptimum(vertices: string[], edges: Array<[string, string]>): number {
    let best = Infinity;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const subset: Array<[string, string]> = [];
        let count = 0;
        for (let i = 0; i < edges.length; i += 1) {
            if ((mask >> i) & 1) {
                subset.push(edges[i] as [string, string]);
                count += 1;
            }
        }
        if (count >= best) continue;
        if (stronglyConnected(vertices, subset)) best = count;
    }
    return best;
}

describe("StronglyConnectedSpanningSubgraph", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(scss.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            const pseudo = scss.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(scss.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = scss.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("returns a strongly connected edge set within twice the optimum", () => {
        const vertices = ["A", "B", "C", "D"];
        const edges: Array<[string, string]> = [
            ["A", "B"],
            ["B", "C"],
            ["C", "A"],
            ["D", "A"],
            ["C", "D"],
            ["B", "D"],
        ];
        const frames = collect({ vertices, edges });
        const last = frames[frames.length - 1];
        const unionSize = Number(last?.meta.union ?? 0);
        const optimum = bruteForceOptimum(vertices, edges);
        expect(unionSize).toBeLessThanOrEqual(2 * optimum);

        // Recover the chosen edges from the final frame's non-idle edges.
        const chosen = (last?.edges ?? [])
            .filter((edge) => edge.state !== "idle")
            .map((edge) => Number(edge.id.replace("edge-", "")));
        const chosenEdges = chosen.map((index) => edges[index] as [string, string]);
        expect(stronglyConnected(vertices, chosenEdges)).toBe(true);
        expect(new Set(chosen).size).toBe(chosen.length);
    });

    it("is deterministic for the same input", () => {
        const first = collect(scss.defaultInput);
        const second = collect(scss.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
    });
});
