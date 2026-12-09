/**
 * hop-spanner.test.ts – Property checks for the hop spanner.
 *
 * The contract is an additive stretch bound: every pair must be reachable in
 * the spanner within its original hop distance plus 2k.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hop-spanner";

interface SpannerTask {
    graph: Record<string, string[]>;
    radius: number;
}

const input = mod.defaultInput as SpannerTask;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function hopDistances(graph: Record<string, string[]>): Map<string, number> {
    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const distances = new Map<string, number>();
    for (const source of vertices) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift();
            if (u === undefined) {
                continue;
            }
            for (const v of graph[u] ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        for (const [target, value] of dist) {
            distances.set(`${source}|${target}`, value);
        }
    }
    return distances;
}

function spannerAdjacency(frames: VisualFrame[]): Record<string, string[]> {
    const last = frames.at(-1);
    const adjacency: Record<string, string[]> = {};
    for (const edge of last?.edges ?? []) {
        if (edge.state !== "sorted") {
            continue;
        }
        const u = edge.sourceId.replace("node-", "");
        const v = edge.targetId.replace("node-", "");
        (adjacency[u] ??= []).push(v);
        (adjacency[v] ??= []).push(u);
    }
    for (const vertex of Object.keys(input.graph)) {
        adjacency[vertex] ??= [];
    }
    return adjacency;
}

describe("HopSpanner", () => {
    it("preserves hop distances within the additive stretch 2k", () => {
        const frames = drain();
        const spanner = spannerAdjacency(frames);
        const original = hopDistances(input.graph);
        const reduced = hopDistances(spanner);
        for (const [key, value] of original) {
            expect(reduced.get(key) ?? Infinity).toBeLessThanOrEqual(value + 2 * input.radius);
        }
    });

    it("only keeps edges of the original graph", () => {
        const originalKeys = new Set<string>();
        for (const [u, neighbors] of Object.entries(input.graph)) {
            for (const v of neighbors) {
                originalKeys.add(u < v ? `${u}|${v}` : `${v}|${u}`);
            }
        }
        for (const edge of drain().at(-1)?.edges ?? []) {
            const u = edge.sourceId.replace("node-", "");
            const v = edge.targetId.replace("node-", "");
            expect(originalKeys.has(u < v ? `${u}|${v}` : `${v}|${u}`)).toBe(true);
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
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
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
