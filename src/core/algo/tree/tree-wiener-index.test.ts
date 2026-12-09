import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treeWiener from "./tree-wiener-index";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...treeWiener.run(input)];
}

function adjacency(task: Task): Map<string, string[]> {
    const adj = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            adj.get(id)?.push(parent);
            adj.get(parent)?.push(id);
        }
    }
    return adj;
}

/** Brute force: breadth-first distance from every vertex and sum the pairs. */
function reference(task: Task): number {
    const adj = adjacency(task);
    let total = 0;
    for (let s = 0; s < task.ids.length; s += 1) {
        const source = task.ids[s] as string;
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i] as string;
            for (const v of adj.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        for (let t = s + 1; t < task.ids.length; t += 1) {
            total += dist.get(task.ids[t] as string) ?? 0;
        }
    }
    return total;
}

const path = (n: number): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    for (let i = 1; i < n; i += 1) {
        parentMap[String(i)] = String(i - 1);
    }
    return { parentMap, ids };
};

const star = (leaves: number): Task => {
    const ids = ["c", ...Array.from({ length: leaves }, (_, i) => `l${i}`)];
    const parentMap: Record<string, string | null> = { c: null };
    for (let i = 0; i < leaves; i += 1) {
        parentMap[`l${i}`] = "c";
    }
    return { parentMap, ids };
};

describe("Tree Wiener Index", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260401;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 1 + (rand() % 9);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            const frames = collect(task);
            expect(frames[frames.length - 1]?.meta.wiener).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 2; n <= 8; n += 1) {
            const expected = (n * (n * n - 1)) / 6;
            expect(collect(path(n)).at(-1)?.meta.wiener).toBe(expected);
            expect(reference(path(n))).toBe(expected);
        }
        for (let k = 1; k <= 6; k += 1) {
            const expected = k * k;
            expect(collect(star(k)).at(-1)?.meta.wiener).toBe(expected);
            expect(reference(star(k))).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treeWiener.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treeWiener.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(treeWiener.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(treeWiener.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(treeWiener.defaultInput)));
    });
});
