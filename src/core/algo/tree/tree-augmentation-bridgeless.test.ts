/**
 * tree-augmentation-bridgeless.test.ts – Exhaustive Prüfer-tree check: the
 * added edges make the tree bridgeless and their count is ceil(L/2).
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-augmentation-bridgeless";
import type { VisualFrame } from "@/types";

interface TreeInput {
    parentMap: Record<string, string | null>;
    ids: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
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

/** Decode a Prüfer sequence into a labeled parent map. */
function fromPrufer(sequence: number[]): TreeInput {
    const n = sequence.length + 2;
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const degree = new Array<number>(n).fill(1);
    for (const value of sequence) degree[value] = (degree[value] ?? 0) + 1;
    const parentMap: Record<string, string | null> = {};
    const edges: Array<[number, number]> = [];
    for (const value of sequence) {
        let leaf = 0;
        while ((degree[leaf] ?? 0) !== 1) leaf += 1;
        edges.push([leaf, value]);
        degree[leaf] = 0;
        degree[value] = (degree[value] ?? 0) - 1;
    }
    const remaining = degree.map((d, i) => (d === 1 ? i : -1)).filter((i) => i >= 0);
    edges.push([remaining[0] as number, remaining[1] as number]);
    for (const [a, b] of edges) {
        parentMap[labels[Math.max(a, b)] as string] = labels[Math.min(a, b)] as string;
    }
    return { parentMap, ids: labels };
}

function isBridgeless(input: TreeInput, added: string[]): boolean {
    const edgeList: Array<[string, string]> = [];
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent) edgeList.push([parent, child]);
    }
    for (const pair of added) {
        const [a, b] = pair.split("-") as [string, string];
        edgeList.push([a, b]);
    }
    const adjacency = new Map<string, Array<{ to: string; id: number }>>(
        input.ids.map((id) => [id, []]),
    );
    edgeList.forEach(([a, b], id) => {
        adjacency.get(a)?.push({ to: b, id });
        adjacency.get(b)?.push({ to: a, id });
    });
    const disc = new Map<string, number>();
    const low = new Map<string, number>();
    let timer = 0;
    let bridges = 0;
    const dfs = (u: string, parentEdge: number): void => {
        disc.set(u, timer);
        low.set(u, timer);
        timer += 1;
        for (const { to, id } of adjacency.get(u) ?? []) {
            if (id === parentEdge) continue;
            if (!disc.has(to)) {
                dfs(to, id);
                low.set(u, Math.min(low.get(u) as number, low.get(to) as number));
                if ((low.get(to) as number) > (disc.get(u) as number)) bridges += 1;
            } else {
                low.set(u, Math.min(low.get(u) as number, disc.get(to) as number));
            }
        }
    };
    dfs(input.ids[0] as string, -1);
    return bridges === 0;
}

function runCase(input: TreeInput): void {
    const frames = [...mod.run(input)];
    checkFrames(frames);
    const meta = frames[frames.length - 1]?.meta;
    const added = meta?.["addedEdges"] as string[];
    const leaves = meta?.["leafCount"] as number;
    expect(added.length).toBe(Math.ceil(leaves / 2));
    expect(isBridgeless(input, added)).toBe(true);
}

function allSequences(n: number): number[][] {
    if (n <= 2) return [[]];
    const total = n ** (n - 2);
    const result: number[][] = [];
    for (let code = 0; code < total; code += 1) {
        const sequence: number[] = [];
        let value = code;
        for (let i = 0; i < n - 2; i += 1) {
            sequence.push(value % n);
            value = Math.floor(value / n);
        }
        result.push(sequence);
    }
    return result;
}

describe("Tree Bridgeless Augmentation", () => {
    it("is optimal and bridgeless on every tree with up to 6 vertices", () => {
        for (let n = 2; n <= 6; n += 1) {
            for (const sequence of allSequences(n)) {
                runCase(fromPrufer(sequence));
            }
        }
    });

    it("handles the single-vertex tree", () => {
        const frames = [...mod.run({ parentMap: {}, ids: ["A"] })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["leafCount"]).toBe(0);
        expect((meta?.["addedEdges"] as string[]).length).toBe(0);
    });

    it("covers odd leaf counts on larger trees", () => {
        const cases: TreeInput[] = [
            { parentMap: { B: "A", C: "A", D: "A", E: "A", F: "A" }, ids: ["A", "B", "C", "D", "E", "F"] },
            { parentMap: { B: "A", C: "B", D: "B", E: "C", F: "C", G: "D" }, ids: ["A", "B", "C", "D", "E", "F", "G"] },
            mod.defaultInput as TreeInput,
        ];
        for (const input of cases) runCase(input);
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
