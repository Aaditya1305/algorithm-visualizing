/**
 * focal-search.test.ts – Bounded-suboptimality guarantee, optimality at w = 1,
 * path validity, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./focal-search";

type Graph = Record<string, Array<[string, number]>>;
type Input = {
    graph: Graph;
    heuristic: Record<string, number>;
    start: string;
    target: string;
    weight: number;
};

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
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
        if (u === null) break;
        if (u === target) return best;
        done.add(u);
        for (const [v, w] of graph[u] ?? []) {
            if (best + w < (dist.get(v) ?? Infinity)) dist.set(v, best + w);
        }
    }
    return dist.get(target) ?? Infinity;
}

function pathCost(input: Input, path: string[]): number {
    let cost = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const edge = (input.graph[path[i] as string] ?? []).find(([v]) => v === path[i + 1]);
        expect(edge).toBeDefined();
        cost += edge?.[1] ?? 0;
    }
    return cost;
}

describe("FocalSearch", () => {
    it("never exceeds w times the optimal cost", () => {
        const input = mod.defaultInput as Input;
        const optimal = dijkstra(input.graph, input.start, input.target);
        const cost = Number(lastFrame(input).meta.cost);
        expect(cost).toBeGreaterThanOrEqual(optimal);
        expect(cost).toBeLessThanOrEqual(input.weight * optimal);
    });

    it("returns a valid path whose cost matches the report", () => {
        const input = mod.defaultInput as Input;
        const meta = lastFrame(input).meta;
        const path = String(meta.path).split("→").filter(Boolean);
        expect(path[0]).toBe(input.start);
        expect(path[path.length - 1]).toBe(input.target);
        expect(pathCost(input, path)).toBe(meta.cost);
    });

    it("is optimal when w = 1", () => {
        const input = mod.defaultInput as Input;
        const optimal = dijkstra(input.graph, input.start, input.target);
        expect(Number(lastFrame({ ...input, weight: 1 }).meta.cost)).toBe(optimal);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(5);
            expect(frame.edges).toHaveLength(7);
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
        expect(first.length).toBeLessThan(2000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
