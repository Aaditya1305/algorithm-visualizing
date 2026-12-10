import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./directed-steiner-tree";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    root: string;
    terminals: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: try every edge subset and keep the cheapest one that reaches all terminals. */
function oracle(task: Task): number {
    const m = task.edges.length;
    let best = Infinity;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let cost = 0;
        const adj = new Map<string, string[]>();
        for (const v of task.vertices) adj.set(v, []);
        for (let i = 0; i < m; i += 1) {
            if ((mask >> i) & 1) {
                const [u, v, w] = task.edges[i] as [string, string, number];
                cost += w;
                adj.get(u)?.push(v);
            }
        }
        if (cost >= best) continue;
        const seen = new Set<string>([task.root]);
        const stack = [task.root];
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const v of adj.get(u) ?? []) {
                if (!seen.has(v)) {
                    seen.add(v);
                    stack.push(v);
                }
            }
        }
        if (task.terminals.every((t) => seen.has(t))) best = cost;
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
            expect(edge.directed).toBe(true);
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

describe("Directed Steiner Tree", () => {
    it("matches the oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const expected = oracle(task);
        expect(frames[frames.length - 1]?.meta["cost"]).toBe(
            Number.isFinite(expected) ? expected : -1,
        );
    });

    it("matches the oracle on random small digraphs", () => {
        const rand = seeded(73);
        for (let trial = 0; trial < 14; trial += 1) {
            const n = 3 + (trial % 3);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Array<[string, string, number]> = [];
            for (const a of vertices) {
                for (const b of vertices) {
                    if (a !== b && rand() < 0.35) {
                        edges.push([a, b, 1 + Math.floor(rand() * 6)]);
                    }
                }
            }
            const terminals = vertices.slice(1).filter(() => rand() < 0.7);
            if (terminals.length === 0) terminals.push(vertices[1] as string);
            const task: Task = { vertices, edges, root: vertices[0] as string, terminals };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["cost"]).toBe(
                Number.isFinite(expected) ? expected : -1,
            );
        }
    });

    it("reports -1 when a terminal is unreachable", () => {
        const task: Task = {
            vertices: ["A", "B", "C"],
            edges: [["A", "B", 1]],
            root: "A",
            terminals: ["C"],
        };
        const frames = collect(task);
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["cost"]).toBe(-1);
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
