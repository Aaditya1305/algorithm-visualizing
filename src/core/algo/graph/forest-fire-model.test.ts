import { describe, expect, it } from "vitest";
import mod from "./forest-fire-model";

interface Edge {
    sourceId: string;
    targetId: string;
}

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: Edge[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalFrame(input: unknown): Frame {
    const all = frames(input);
    return all[all.length - 1];
}

function symmetric(graph: Record<string, string[]>): Record<string, string[]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const sets = new Map(labels.map((l) => [l, new Set<string>()]));
    for (const [u, ns] of Object.entries(graph)) {
        for (const v of ns) {
            if (u === v || !sets.has(v)) continue;
            sets.get(u)?.add(v);
            sets.get(v)?.add(u);
        }
    }
    const out: Record<string, string[]> = {};
    for (const l of labels) out[l] = [...(sets.get(l) as Set<string>)].sort();
    return out;
}

function component(graph: Record<string, string[]>, start: string): Set<string> {
    const adj = symmetric(graph);
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
        const u = queue.shift() as string;
        for (const v of adj[u] ?? []) {
            if (!seen.has(v)) {
                seen.add(v);
                queue.push(v);
            }
        }
    }
    return seen;
}

describe("Forest Fire Sampling", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("burns only the seed when both probabilities are zero", () => {
        const input = { ...(mod.defaultInput as object), forward: 0, backward: 0 };
        const last = finalFrame(input);
        expect(last.meta.burnedCount).toBe(1);
        expect(last.meta.edgeCount).toBe(0);
    });

    it("with p = 1 and q = 0 covers the seed component with a spanning tree", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]>; seed: string };
        const last = finalFrame({ ...input, forward: 1, backward: 0 });
        const reachable = component(input.graph, input.seed);
        const burned = String(last.meta.burnedList).split(",").filter(Boolean);
        expect(new Set(burned)).toEqual(reachable);
        expect(last.meta.edgeCount).toBe(reachable.size - 1);
    });

    it("stays inside the seed component and the burned edges connect the burned set", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]>; seed: string };
        const last = finalFrame(mod.defaultInput);
        const reachable = component(input.graph, input.seed);
        const burned = String(last.meta.burnedList).split(",").filter(Boolean);
        for (const v of burned) expect(reachable.has(v)).toBe(true);

        const ids = new Map(last.entities.map((e) => [e.id, e.label]));
        const adjacency = new Map<string, string[]>(burned.map((v) => [v, []]));
        for (const edge of last.edges) {
            const u = ids.get(edge.sourceId) as string;
            const v = ids.get(edge.targetId) as string;
            adjacency.get(u)?.push(v);
            adjacency.get(v)?.push(u);
        }
        const seen = new Set([burned[0]]);
        const queue = [burned[0]];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adjacency.get(u) ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        expect(seen.size).toBe(burned.length);
    });

    it("is deterministic for a fixed random seed", () => {
        const first = finalFrame(mod.defaultInput);
        const second = finalFrame(mod.defaultInput);
        expect(first.meta.burnedList).toEqual(second.meta.burnedList);
        expect(first.edges.map((e) => `${e.sourceId}-${e.targetId}`)).toEqual(
            second.edges.map((e) => `${e.sourceId}-${e.targetId}`),
        );
    });
});
