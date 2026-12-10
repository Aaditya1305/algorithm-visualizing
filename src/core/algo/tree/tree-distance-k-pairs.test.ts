import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import distanceKPairs from "./tree-distance-k-pairs";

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
    k: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...distanceKPairs.run(input)];
}

/** Brute force: breadth-first distance from every source and count pairs once. */
function reference(task: Task): number {
    const adjacency = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }
    let count = 0;
    for (let i = 0; i < task.ids.length; i += 1) {
        const source = task.ids[i] as string;
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let q = 0; q < queue.length; q += 1) {
            const u = queue[q] as string;
            for (const v of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        for (let j = i + 1; j < task.ids.length; j += 1) {
            if (dist.get(task.ids[j] as string) === task.k) {
                count += 1;
            }
        }
    }
    return count;
}

const path = (n: number, k: number): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    for (let i = 1; i < n; i += 1) {
        parentMap[String(i)] = String(i - 1);
    }
    return { parentMap, ids, k };
};

const star = (leaves: number, k: number): Task => {
    const ids = ["c", ...Array.from({ length: leaves }, (_, i) => `l${i}`)];
    const parentMap: Record<string, string | null> = { c: null };
    for (let i = 0; i < leaves; i += 1) {
        parentMap[`l${i}`] = "c";
    }
    return { parentMap, ids, k };
};

describe("Tree Distance-K Pairs", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260408;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 1 + (rand() % 10);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids, k: rand() % (n + 2) };
            expect(collect(task).at(-1)?.meta.pairs).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 2; n <= 10; n += 1) {
            for (let k = 1; k < n; k += 1) {
                expect(collect(path(n, k)).at(-1)?.meta.pairs).toBe(n - k);
                expect(reference(path(n, k))).toBe(n - k);
            }
        }
        for (let leaves = 1; leaves <= 7; leaves += 1) {
            expect(collect(star(leaves, 1)).at(-1)?.meta.pairs).toBe(leaves);
            expect(reference(star(leaves, 1))).toBe(leaves);
            expect(collect(star(leaves, 2)).at(-1)?.meta.pairs).toBe((leaves * (leaves - 1)) / 2);
            expect(reference(star(leaves, 2))).toBe((leaves * (leaves - 1)) / 2);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(distanceKPairs.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(distanceKPairs.pseudocode!.length);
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
        expect(lines.size).toBe(distanceKPairs.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(distanceKPairs.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(distanceKPairs.defaultInput)));
    });
});
