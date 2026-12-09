/**
 * maximum-induced-matching.test.ts - Exhaustive edge-subset check, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-induced-matching";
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

function edgeList(adjacency: Adj): Array<[string, string]> {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            if (!vertices.includes(b) || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([a, b]);
        }
    }
    return edges;
}

function isInducedMatching(subset: Array<[string, string]>, adjacency: Adj): boolean {
    const used = new Set<string>();
    for (const [a, b] of subset) {
        if (used.has(a) || used.has(b)) return false;
        used.add(a);
        used.add(b);
    }
    for (let i = 0; i < subset.length; i += 1) {
        for (let j = i + 1; j < subset.length; j += 1) {
            const first = subset[i];
            const second = subset[j];
            if (!first || !second) continue;
            for (const u of first) {
                for (const v of second) {
                    if ((adjacency[u] ?? []).includes(v)) return false;
                }
            }
        }
    }
    return true;
}

function bruteForce(adjacency: Adj): number {
    const edges = edgeList(adjacency);
    let best = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const subset = edges.filter((_edge, index) => (mask & (1 << index)) !== 0);
        if (subset.length <= best) continue;
        if (isInducedMatching(subset, adjacency)) best = subset.length;
    }
    return best;
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { adjacency: Adj }).adjacency,
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
    { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C", "E"], E: ["D"] },
];

describe("Maximum Induced Matching", () => {
    it("matches exhaustive edge-subset search", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["size"]).toBe(bruteForce(adjacency));
            const matching = ((meta?.["matching"] as string[]) ?? []).map(
                (edge) => edge.split("-") as [string, string],
            );
            expect(isInducedMatching(matching, adjacency)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
