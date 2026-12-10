import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-cycle-through-vertex";

interface Task {
    graph: Record<string, Array<[string, number]>>;
    vertex: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function undirected(
    graph: Record<string, Array<[string, number]>>,
): Map<string, Map<string, number>> {
    const adj = new Map<string, Map<string, number>>();
    const ensure = (v: string): Map<string, number> => {
        let m = adj.get(v);
        if (!m) {
            m = new Map();
            adj.set(v, m);
        }
        return m;
    };
    for (const [u, list] of Object.entries(graph)) {
        ensure(u);
        for (const [v, w] of list) {
            ensure(v);
            const keep = Math.min(ensure(u).get(v) ?? Infinity, ensure(v).get(u) ?? Infinity, w);
            ensure(u).set(v, keep);
            ensure(v).set(u, keep);
        }
    }
    return adj;
}

/** Independent oracle: enumerate simple cycles through v with a depth-first walk. */
function oracle(task: Task): number {
    const adj = undirected(task.graph);
    const v = task.vertex;
    let best = Infinity;
    const visited = new Set<string>([v]);
    const dfs = (u: string, cost: number, depth: number): void => {
        for (const [w, wt] of adj.get(u) ?? []) {
            if (w === v) {
                if (depth >= 2) best = Math.min(best, cost + wt);
            } else if (!visited.has(w)) {
                visited.add(w);
                dfs(w, cost + wt, depth + 1);
                visited.delete(w);
            }
        }
    };
    dfs(v, 0, 0);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Minimum Cycle Through a Vertex", () => {
    it("matches the oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const expected = oracle(task);
        expect(frames[frames.length - 1]?.meta["best"]).toBe(
            Number.isFinite(expected) ? expected : -1,
        );
    });

    it("matches the oracle on random small graphs", () => {
        const rand = seeded(11);
        for (let trial = 0; trial < 18; trial += 1) {
            const n = 3 + (trial % 4);
            const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number]>> = {};
            for (const name of names) graph[name] = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() < 0.45) {
                        const w = 1 + Math.floor(rand() * 6);
                        graph[names[i] as string]?.push([names[j] as string, w]);
                        graph[names[j] as string]?.push([names[i] as string, w]);
                    }
                }
            }
            const task: Task = { graph, vertex: names[trial % n] as string };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["best"]).toBe(
                Number.isFinite(expected) ? expected : -1,
            );
        }
    });

    it("reports -1 when no cycle contains the vertex", () => {
        const task: Task = {
            graph: {
                A: [["B", 2]],
                B: [
                    ["A", 2],
                    ["C", 3],
                ],
                C: [["B", 3]],
            },
            vertex: "A",
        };
        const frames = collect(task);
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["best"]).toBe(-1);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
