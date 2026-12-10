import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import robinsonFoulds from "./robinson-foulds-distance";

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

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...robinsonFoulds.run(input)];
}

/** Independent split extraction: cut each edge and breadth-first the child side. */
function referenceSplits(tree: TreeSpec, leafIndex: Map<string, number>, full: number): Set<string> {
    const adjacency = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    for (const id of tree.ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent !== null) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }
    const splits = new Set<string>();
    for (const id of tree.ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent === null) {
            continue;
        }
        const seen = new Set<string>([id]);
        const queue = [id];
        for (let q = 0; q < queue.length; q += 1) {
            const u = queue[q] as string;
            for (const v of adjacency.get(u) ?? []) {
                if ((u === id && v === parent) || (u === parent && v === id)) {
                    continue;
                }
                if (!seen.has(v)) {
                    seen.add(v);
                    queue.push(v);
                }
            }
        }
        let mask = 0;
        for (const vertex of seen) {
            if (leafIndex.has(vertex)) {
                mask |= 1 << (leafIndex.get(vertex) as number);
            }
        }
        splits.add(String(Math.min(mask, full ^ mask)));
    }
    return splits;
}

function referenceDistance(a: TreeSpec, b: TreeSpec, leaves: string[]): number {
    const leafIndex = new Map(leaves.map((id, index) => [id, index]));
    const full = (1 << leaves.length) - 1;
    const sa = referenceSplits(a, leafIndex, full);
    const sb = referenceSplits(b, leafIndex, full);
    let distance = 0;
    for (const key of sa) {
        if (!sb.has(key)) {
            distance += 1;
        }
    }
    for (const key of sb) {
        if (!sa.has(key)) {
            distance += 1;
        }
    }
    return distance;
}

function makeRandomBinaryTree(leaves: string[], rand: () => number): TreeSpec {
    const parentMap: Record<string, string | null> = {};
    const ids: string[] = [];
    let counter = 0;
    const build = (group: string[]): string => {
        if (group.length === 1) {
            const leaf = group[0] as string;
            ids.push(leaf);
            return leaf;
        }
        const node = `i${counter}`;
        counter += 1;
        ids.push(node);
        const cut = 1 + (rand() % (group.length - 1));
        const left = build(group.slice(0, cut));
        const right = build(group.slice(cut));
        parentMap[left] = node;
        parentMap[right] = node;
        return node;
    };
    const root = build(leaves);
    parentMap[root] = null;
    return { parentMap, ids };
}

describe("Robinson-Foulds Distance", () => {
    it("matches an independent split computation on random binary trees", () => {
        let seed = 20260405;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const leaves = ["A", "B", "C", "D", "E", "F"];
        for (let trial = 0; trial < 12; trial += 1) {
            const a = makeRandomBinaryTree(leaves, rand);
            const b = makeRandomBinaryTree(leaves, rand);
            const expected = referenceDistance(a, b, leaves);
            const frames = collect({ leafIds: leaves, treeA: a, treeB: b });
            expect(frames.at(-1)?.meta.rf).toBe(expected);
            const swapped = collect({ leafIds: leaves, treeA: b, treeB: a });
            expect(swapped.at(-1)?.meta.rf).toBe(expected);
            expect(expected).toBeLessThanOrEqual(2 * (leaves.length - 3));
        }
    });

    it("is zero for identical trees", () => {
        const leaves = ["A", "B", "C", "D"];
        const tree: TreeSpec = {
            parentMap: { r: null, x: "r", y: "r", A: "x", B: "x", C: "y", D: "y" },
            ids: ["r", "x", "y", "A", "B", "C", "D"],
        };
        expect(collect({ leafIds: leaves, treeA: tree, treeB: tree }).at(-1)?.meta.rf).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(robinsonFoulds.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(robinsonFoulds.pseudocode!.length);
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
        expect(lines.size).toBe(robinsonFoulds.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(robinsonFoulds.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(robinsonFoulds.defaultInput)));
    });
});
