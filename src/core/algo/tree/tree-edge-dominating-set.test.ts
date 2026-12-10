import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import edgeDominating from "./tree-edge-dominating-set";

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
    return [...edgeDominating.run(input)];
}

/** Brute force: try every edge subset and keep the smallest dominating one. */
function reference(task: Task): number {
    const edges: Array<[string, string]> = [];
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            edges.push([parent, id]);
        }
    }
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const chosen = edges.filter((_, index) => (mask >> index) & 1);
        if (chosen.length >= best) {
            continue;
        }
        const covered = new Set<string>();
        for (const [u, v] of chosen) {
            covered.add(u);
            covered.add(v);
        }
        const dominatesAll = edges.every(([u, v]) => {
            const inSet = chosen.some(([a, b]) => (a === u && b === v) || (a === v && b === u));
            return inSet || covered.has(u) || covered.has(v);
        });
        if (dominatesAll) {
            best = chosen.length;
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

describe("Tree Edge Dominating Set", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260406;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 1 + (rand() % 10);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            expect(collect(task).at(-1)?.meta.answer).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 1; n <= 10; n += 1) {
            expect(collect(path(n)).at(-1)?.meta.answer).toBe(Math.floor((n + 1) / 3));
            expect(reference(path(n))).toBe(Math.floor((n + 1) / 3));
        }
        for (let leaves = 1; leaves <= 6; leaves += 1) {
            expect(collect(star(leaves)).at(-1)?.meta.answer).toBe(1);
            expect(reference(star(leaves))).toBe(1);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(edgeDominating.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(edgeDominating.pseudocode!.length);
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
        expect(lines.size).toBe(edgeDominating.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(edgeDominating.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(edgeDominating.defaultInput)));
    });
});
