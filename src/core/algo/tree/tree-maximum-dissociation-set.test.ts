import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import dissociation from "./tree-maximum-dissociation-set";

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
    return [...dissociation.run(input)];
}

/** Brute force: largest subset whose induced subgraph has maximum degree <= 1. */
function reference(task: Task): number {
    const n = task.ids.length;
    let best = 0;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let size = 0;
        for (let i = 0; i < n; i += 1) {
            size += (mask >> i) & 1;
        }
        if (size <= best) {
            continue;
        }
        const degree = new Map<number, number>();
        let ok = true;
        for (let i = 0; i < n && ok; i += 1) {
            if (((mask >> i) & 1) === 0) {
                continue;
            }
            const parent = task.parentMap[task.ids[i] as string] ?? null;
            if (parent === null) {
                continue;
            }
            const j = task.ids.indexOf(parent);
            if (((mask >> j) & 1) === 1) {
                degree.set(i, (degree.get(i) ?? 0) + 1);
                degree.set(j, (degree.get(j) ?? 0) + 1);
                if ((degree.get(i) as number) > 1 || (degree.get(j) as number) > 1) {
                    ok = false;
                }
            }
        }
        if (ok) {
            best = size;
        }
    }
    return best;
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

describe("Tree Maximum Dissociation Set", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260409;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 1 + (rand() % 11);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            expect(collect(task).at(-1)?.meta.size).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 1; n <= 10; n += 1) {
            const expected = Math.ceil((2 * n) / 3);
            expect(collect(path(n)).at(-1)?.meta.size).toBe(expected);
            expect(reference(path(n))).toBe(expected);
        }
        for (let leaves = 1; leaves <= 7; leaves += 1) {
            const expected = Math.max(leaves, 2);
            expect(collect(star(leaves)).at(-1)?.meta.size).toBe(expected);
            expect(reference(star(leaves))).toBe(expected);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(dissociation.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(dissociation.pseudocode!.length);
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
        expect(lines.size).toBe(dissociation.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(dissociation.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(dissociation.defaultInput)));
    });
});
