import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treeHosoya from "./tree-hosoya-index";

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
    return [...treeHosoya.run(input)];
}

/** Brute force: enumerate every edge subset and keep the matchings. */
function reference(task: Task): number {
    const edges: Array<[string, string]> = [];
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            edges.push([id, parent]);
        }
    }
    let count = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const used = new Set<string>();
        let ok = true;
        for (let e = 0; e < edges.length; e += 1) {
            if (((mask >> e) & 1) === 0) {
                continue;
            }
            const [a, b] = edges[e] as [string, string];
            if (used.has(a) || used.has(b)) {
                ok = false;
                break;
            }
            used.add(a);
            used.add(b);
        }
        if (ok) {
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

describe("Tree Hosoya Index", () => {
    it("matches brute force on random small trees", () => {
        let seed = 7717;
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
            expect(frames[frames.length - 1]?.meta.hosoya).toBe(reference(task));
        }
    });

    it("counts matchings of paths and stars", () => {
        const fib = [0, 1];
        for (let i = 2; i <= 10; i += 1) {
            fib[i] = (fib[i - 1] as number) + (fib[i - 2] as number);
        }
        for (let n = 1; n <= 9; n += 1) {
            const expected = fib[n + 1] as number;
            expect(collect(path(n)).at(-1)?.meta.hosoya).toBe(expected);
            expect(reference(path(n))).toBe(expected);
        }
        for (let k = 1; k <= 6; k += 1) {
            const expected = k + 1;
            expect(collect(star(k)).at(-1)?.meta.hosoya).toBe(expected);
            expect(reference(star(k))).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treeHosoya.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treeHosoya.pseudocode!.length);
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
        expect(lines.size).toBe(treeHosoya.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(treeHosoya.defaultInput);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(treeHosoya.defaultInput)));
    });
});
