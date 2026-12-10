import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./group-steiner-tree";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    groups: string[][];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function mstOfSubset(task: Task, subset: Set<string>): number {
    if (subset.size === 1) return 0;
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        let r = x;
        while ((parent.get(r) ?? r) !== r) r = parent.get(r) as string;
        while ((parent.get(x) ?? x) !== x) {
            const next = parent.get(x) as string;
            parent.set(x, r);
            x = next;
        }
        return r;
    };
    for (const v of subset) parent.set(v, v);
    let weight = 0;
    const usable = task.edges
        .filter(([u, v]) => subset.has(u) && subset.has(v))
        .sort((a, b) => a[2] - b[2]);
    for (const [u, v, w] of usable) {
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
            weight += w;
        }
    }
    const root = find([...subset][0] as string);
    for (const v of subset) {
        if (find(v) !== root) return Infinity;
    }
    return weight;
}

/** Independent oracle: best MST over every vertex subset hitting all groups. */
function oracle(task: Task): number {
    const n = task.vertices.length;
    let best = Infinity;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const subset = new Set<string>();
        for (let i = 0; i < n; i += 1) {
            if ((mask >> i) & 1) subset.add(task.vertices[i] as string);
        }
        if (!task.groups.every((group) => group.some((member) => subset.has(member)))) continue;
        best = Math.min(best, mstOfSubset(task, subset));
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

describe("Group Steiner Tree", () => {
    it("matches the oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const expected = oracle(task);
        expect(frames[frames.length - 1]?.meta["cost"]).toBe(
            Number.isFinite(expected) ? expected : -1,
        );
    });

    it("matches the oracle on random small graphs", () => {
        const rand = seeded(59);
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 3 + (trial % 4);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Array<[string, string, number]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() < 0.5) {
                        edges.push([
                            vertices[i] as string,
                            vertices[j] as string,
                            1 + Math.floor(rand() * 6),
                        ]);
                    }
                }
            }
            const groupCount = 1 + (trial % 3);
            const groups: string[][] = Array.from({ length: groupCount }, () => []);
            for (const v of vertices) {
                groups[Math.floor(rand() * groupCount)]?.push(v);
            }
            const clean = groups.filter((grp) => grp.length > 0);
            if (clean.length === 0) clean.push([vertices[0] as string]);
            const task: Task = { vertices, edges, groups: clean };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["cost"]).toBe(
                Number.isFinite(expected) ? expected : -1,
            );
        }
    });

    it("reports a reconstructed tree whose weight matches the cost", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        const last = frames[frames.length - 1];
        const cost = last?.meta["cost"] as number;
        const treeEdges = (last?.meta["treeEdges"] as string[] | undefined) ?? [];
        const weightOf = (key: string): number => {
            const [a, b] = key.split("-");
            const edge = task.edges.find(([u, v]) => (u === a && v === b) || (u === b && v === a));
            return edge ? edge[2] : 0;
        };
        const total = treeEdges.reduce((s, key) => s + weightOf(key), 0);
        expect(total).toBe(cost);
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
