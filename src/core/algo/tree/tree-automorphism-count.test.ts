import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treeAutomorphism from "./tree-automorphism-count";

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
    return [...treeAutomorphism.run(input)];
}

/** Brute force: count permutations of the vertices that preserve adjacency. */
function reference(task: Task): number {
    const { ids, parentMap } = task;
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));
    const adj = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
    for (const id of ids) {
        const p = parentMap[id] ?? null;
        if (p !== null) {
            const i = index.get(id) ?? 0;
            const j = index.get(p) ?? 0;
            adj[i]![j] = true;
            adj[j]![i] = true;
        }
    }
    const used = Array<boolean>(n).fill(false);
    const current: number[] = [];
    let count = 0;
    const recurse = (): void => {
        const pos = current.length;
        if (pos === n) {
            count += 1;
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) {
                continue;
            }
            let ok = true;
            for (let k = 0; k < pos; k += 1) {
                if (adj[k]![pos] !== adj[current[k] as number]![v]) {
                    ok = false;
                    break;
                }
            }
            if (!ok) {
                continue;
            }
            used[v] = true;
            current.push(v);
            recurse();
            current.pop();
            used[v] = false;
        }
    };
    recurse();
    return count;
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

describe("Tree Automorphism Counting", () => {
    it("matches brute force on random small trees", () => {
        let seed = 99991;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 14; trial += 1) {
            const n = 1 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            const frames = collect(task);
            expect(frames[frames.length - 1]?.meta.automorphisms).toBe(reference(task));
        }
    });

    it("counts the symmetries of paths and stars", () => {
        for (const [task, expected] of [
            [path(1), 1],
            [path(2), 2],
            [path(4), 2],
            [path(5), 2],
            [path(7), 2],
            [star(3), 6],
            [star(4), 24],
        ] as Array<[Task, number]>) {
            const frames = collect(task);
            expect(frames[frames.length - 1]?.meta.automorphisms).toBe(expected);
            expect(reference(task)).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treeAutomorphism.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treeAutomorphism.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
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
        expect(lines.size).toBe(treeAutomorphism.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(treeAutomorphism.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(treeAutomorphism.defaultInput))).toBe(
            JSON.stringify(collect(treeAutomorphism.defaultInput)),
        );
    });
});
