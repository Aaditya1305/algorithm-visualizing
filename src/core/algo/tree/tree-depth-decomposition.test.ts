/**
 * tree-depth-decomposition.test.ts - Brute-force vertex-ranking check, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-depth-decomposition";
import type { VisualFrame } from "@/types";

type Parents = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function buildAdjacency(parentMap: Parents, ids: string[]): Map<string, string[]> {
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(id)?.push(parent);
            adjacency.get(parent)?.push(id);
        }
    }
    return adjacency;
}

function pathBetween(adjacency: Map<string, string[]>, from: string, to: string): string[] {
    const parent = new Map<string, string | null>([[from, null]]);
    const queue: string[] = [from];
    while (queue.length > 0) {
        const current = queue.shift();
        if (current === undefined) continue;
        if (current === to) break;
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!parent.has(neighbor)) {
                parent.set(neighbor, current);
                queue.push(neighbor);
            }
        }
    }
    const path: string[] = [];
    let cursor: string | null = to;
    while (cursor !== null) {
        path.push(cursor);
        cursor = parent.get(cursor) ?? null;
    }
    return path.reverse();
}

function bruteForceDepth(parentMap: Parents, ids: string[]): number {
    const adjacency = buildAdjacency(parentMap, ids);
    const n = ids.length;
    const indexOf = new Map(ids.map((id, index) => [id, index]));
    const paths = new Map<string, number[]>();
    for (let a = 0; a < n; a += 1) {
        for (let b = a + 1; b < n; b += 1) {
            const path = pathBetween(adjacency, ids[a] ?? "", ids[b] ?? "");
            paths.set(`${a}|${b}`, path.map((id) => indexOf.get(id) ?? 0));
        }
    }

    let best = n + 1;
    const ranks = new Array<number>(n).fill(0);
    const recurse = (index: number): void => {
        if (index === n) {
            const maxRank = Math.max(...ranks);
            if (maxRank + 1 >= best) return;
            for (let a = 0; a < n; a += 1) {
                for (let b = a + 1; b < n; b += 1) {
                    if (ranks[a] !== ranks[b]) continue;
                    const path = paths.get(`${a}|${b}`) ?? [];
                    const rank = ranks[a] ?? 0;
                    if (!path.some((vertex) => (ranks[vertex] ?? 0) > rank)) return;
                }
            }
            best = maxRank + 1;
            return;
        }
        for (let rank = 0; rank < n; rank += 1) {
            ranks[index] = rank;
            recurse(index + 1);
        }
    };
    recurse(0);
    return best;
}

function rankingIsValid(ranking: Map<string, number>, parentMap: Parents, ids: string[]): boolean {
    const adjacency = buildAdjacency(parentMap, ids);
    for (let a = 0; a < ids.length; a += 1) {
        for (let b = a + 1; b < ids.length; b += 1) {
            const first = ids[a] ?? "";
            const second = ids[b] ?? "";
            if (ranking.get(first) !== ranking.get(second)) continue;
            const rank = ranking.get(first) ?? 0;
            const path = pathBetween(adjacency, first, second);
            if (!path.some((vertex) => (ranking.get(vertex) ?? 0) > rank)) return false;
        }
    }
    return true;
}

const TREES: Array<{ parentMap: Parents; ids: string[] }> = [
    { parentMap: { A: null, B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"] },
    { parentMap: { A: null, B: "A", C: "A", D: "A", E: "A" }, ids: ["A", "B", "C", "D", "E"] },
    {
        parentMap: { A: null, B: "A", C: "A", D: "B", E: "B", F: "C" },
        ids: ["A", "B", "C", "D", "E", "F"],
    },
    {
        parentMap: { A: null, B: "A", C: "B", D: "B", E: "C", F: "D" },
        ids: ["A", "B", "C", "D", "E", "F"],
    },
];

describe("Tree-Depth Decomposition", () => {
    it("matches brute-force vertex ranking on small trees", () => {
        for (const tree of TREES) {
            const frames = [...mod.run(tree)];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["treeDepth"]).toBe(bruteForceDepth(tree.parentMap, tree.ids));
        }
    });

    it("produces a valid ranking on the default tree", () => {
        const defaultInput = mod.defaultInput as { parentMap: Parents; ids: string[] };
        const frames = [...mod.run(defaultInput)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        const ranking = new Map<string, number>();
        for (const entry of (meta?.["ranking"] as string[]) ?? []) {
            const [id, rank] = entry.split(":");
            if (id !== undefined && rank !== undefined) ranking.set(id, Number(rank));
        }
        expect(rankingIsValid(ranking, defaultInput.parentMap, defaultInput.ids)).toBe(true);
        expect(Math.max(...ranking.values())).toBe(meta?.["treeDepth"]);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
