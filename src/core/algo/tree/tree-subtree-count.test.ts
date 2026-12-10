import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import subtreeCount from "./tree-subtree-count";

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
    return [...subtreeCount.run(input)];
}

/** Brute force: test every nonempty vertex subset for connectivity. */
function reference(task: Task): number {
    const adjacency = new Map<string, string[]>(task.ids.map((id) => [id, []]));
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }
    const n = task.ids.length;
    let count = 0;
    for (let mask = 1; mask < 1 << n; mask += 1) {
        const members = task.ids.filter((_, index) => (mask >> index) & 1);
        const seen = new Set<string>([members[0] as string]);
        const queue = [members[0] as string];
        for (let q = 0; q < queue.length; q += 1) {
            const u = queue[q] as string;
            for (const v of adjacency.get(u) ?? []) {
                if (((mask >> task.ids.indexOf(v)) & 1) === 1 && !seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        if (seen.size === members.length) {
            count += 1;
        }
    }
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

describe("Tree Subtree Count", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260404;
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
            const task: Task = { parentMap, ids };
            expect(collect(task).at(-1)?.meta.total).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 1; n <= 10; n += 1) {
            expect(collect(path(n)).at(-1)?.meta.total).toBe((n * (n + 1)) / 2);
            expect(reference(path(n))).toBe((n * (n + 1)) / 2);
        }
        for (let leaves = 1; leaves <= 8; leaves += 1) {
            expect(collect(star(leaves)).at(-1)?.meta.total).toBe(leaves + 2 ** leaves);
            expect(reference(star(leaves))).toBe(leaves + 2 ** leaves);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(subtreeCount.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(subtreeCount.pseudocode!.length);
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
        expect(lines.size).toBe(subtreeCount.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(subtreeCount.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(subtreeCount.defaultInput)));
    });
});
