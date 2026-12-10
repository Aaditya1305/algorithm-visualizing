import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-range-spanning-tree";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: scan every connected spanning subgraph and take its edge range. */
function oracle(task: Task): number {
    const n = task.vertices.length;
    const m = task.edges.length;
    if (n === 0) return Infinity;
    if (n === 1) return 0;
    const idx = new Map(task.vertices.map((v, i) => [v, i]));
    let best = Infinity;
    for (let mask = 1; mask < 1 << m; mask += 1) {
        const parent = Array.from({ length: n }, (_, i) => i);
        const find = (x: number): number => {
            while (parent[x] !== x) {
                parent[x] = parent[parent[x] as number] as number;
                x = parent[x] as number;
            }
            return x;
        };
        const touched = new Set<number>();
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = 0; i < m; i += 1) {
            if ((mask >> i) & 1) {
                const [u, v, w] = task.edges[i] as [string, string, number];
                const a = idx.get(u) as number;
                const b = idx.get(v) as number;
                touched.add(a);
                touched.add(b);
                lo = Math.min(lo, w);
                hi = Math.max(hi, w);
                parent[find(a)] = find(b);
            }
        }
        if (touched.size !== n) continue;
        const root = find(0);
        let connected = true;
        for (let v = 1; v < n; v += 1) {
            if (find(v) !== root) connected = false;
        }
        if (connected) best = Math.min(best, hi - lo);
    }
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

describe("Minimum Range Spanning Tree", () => {
    it("matches the oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const expected = oracle(task);
        expect(frames[frames.length - 1]?.meta["bestRange"]).toBe(
            Number.isFinite(expected) ? expected : -1,
        );
    });

    it("matches the oracle on random small graphs", () => {
        const rand = seeded(89);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 2 + (trial % 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Array<[string, string, number]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() < 0.5) {
                        edges.push([
                            vertices[i] as string,
                            vertices[j] as string,
                            1 + Math.floor(rand() * 9),
                        ]);
                    }
                }
            }
            const task: Task = { vertices, edges };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["bestRange"]).toBe(
                Number.isFinite(expected) ? expected : -1,
            );
        }
    });

    it("reports a tree whose range equals the reported best", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        const last = frames[frames.length - 1];
        const best = last?.meta["bestRange"] as number;
        const treeEdges = (last?.meta["treeEdges"] as string[] | undefined) ?? [];
        const weights = treeEdges.map((key) => {
            const [a, b] = key.split("-");
            const edge = task.edges.find(([u, v]) => (u === a && v === b) || (u === b && v === a));
            return edge ? edge[2] : 0;
        });
        expect(weights.length).toBe(task.vertices.length - 1);
        expect(Math.max(...weights) - Math.min(...weights)).toBe(best);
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
