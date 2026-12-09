/**
 * partial-expansion-a-star.test.ts – Optimality against Dijkstra, path
 * validity, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./partial-expansion-a-star";

type Graph = Record<string, Array<[string, number]>>;
interface Input {
    graph: Graph;
    heuristic: Record<string, number>;
    start: string;
    target: string;
    delta: number;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

function dijkstra(graph: Graph, start: string, target: string): number {
    const dist = new Map<string, number>(Object.keys(graph).map((v) => [v, Infinity]));
    const done = new Set<string>();
    dist.set(start, 0);
    while (true) {
        let u: string | null = null;
        let best = Infinity;
        for (const [v, d] of dist) {
            if (!done.has(v) && d < best) {
                best = d;
                u = v;
            }
        }
        if (u === null) {
            break;
        }
        if (u === target) {
            return best;
        }
        done.add(u);
        for (const [v, w] of graph[u] ?? []) {
            if (best + w < (dist.get(v) ?? Infinity)) {
                dist.set(v, best + w);
            }
        }
    }
    return dist.get(target) ?? Infinity;
}

describe("PartialExpansionAStar", () => {
    it("finds the optimal cost for several bands", () => {
        const optimal = dijkstra(input.graph, input.start, input.target);
        for (const delta of [0, 1, 3, 10]) {
            expect(Number(lastFrame({ ...input, delta }).meta.cost)).toBe(optimal);
        }
    });

    it("reports a real path whose weight matches the cost", () => {
        const frame = lastFrame();
        const path = String(frame.meta.path).split("→").filter(Boolean);
        expect(path[0]).toBe(input.start);
        expect(path[path.length - 1]).toBe(input.target);
        let cost = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const edge = (input.graph[path[i] as string] ?? []).find(([v]) => v === path[i + 1]);
            expect(edge).toBeDefined();
            cost += edge?.[1] ?? 0;
        }
        expect(cost).toBe(Number(frame.meta.cost));
    });

    it("handles an unreachable target", () => {
        const frame = lastFrame({ ...input, graph: { A: [], B: [] }, start: "A", target: "B" });
        expect(Number(frame.meta.cost)).toBe(-1);
        expect(String(frame.meta.path)).toBe("");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(2000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
