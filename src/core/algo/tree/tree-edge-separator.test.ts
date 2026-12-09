/**
 * tree-edge-separator.test.ts - Brute-force balanced edge, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-edge-separator";
import type { VisualFrame } from "@/types";

type ParentMap = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.meta).toBeDefined();
    });
}

function bruteBestEdge(parentMap: ParentMap, ids: string[]): {
    edge: string;
    a: number;
    b: number;
    imbalance: number;
} {
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of Object.entries(parentMap)) {
        if (!parent || !ids.includes(child) || !ids.includes(parent)) continue;
        adjacency.get(child)?.push(parent);
        adjacency.get(parent)?.push(child);
    }
    let best = { edge: "", a: 0, b: 0, imbalance: Number.POSITIVE_INFINITY };
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (!parent || !ids.includes(parent)) continue;
        const seen = new Set([id]);
        const queue = [id];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const w of adjacency.get(u) ?? []) {
                if ((u === id && w === parent) || (u === parent && w === id)) continue;
                if (!seen.has(w)) {
                    seen.add(w);
                    queue.push(w);
                }
            }
        }
        const a = seen.size;
        const b = ids.length - a;
        const imbalance = Math.abs(a - b);
        if (imbalance < best.imbalance) {
            best = { edge: `${parent}-${id}`, a, b, imbalance };
        }
    }
    return best;
}

describe("Tree Edge Separator", () => {
    it("matches a brute-force most balanced edge", () => {
        const inputs: Array<{ parentMap: ParentMap; ids: string[] }> = [
            mod.defaultInput as { parentMap: ParentMap; ids: string[] },
            { parentMap: { B: "A", C: "B", D: "C", E: "D" }, ids: ["A", "B", "C", "D", "E"] },
            { parentMap: { B: "A", C: "A", D: "A", E: "A" }, ids: ["A", "B", "C", "D", "E"] },
        ];
        for (const { parentMap, ids } of inputs) {
            const frames = [...mod.run({ parentMap, ids })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const expected = bruteBestEdge(parentMap, ids);
            expect(String(meta?.["bestEdge"])).toBe(expected.edge);
            expect(Number(meta?.["imbalance"])).toBe(expected.imbalance);
            expect(
                [Number(meta?.["partA"]), Number(meta?.["partB"])].sort((x, y) => x - y),
            ).toEqual([expected.a, expected.b].sort((x, y) => x - y));
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles an empty tree", () => {
        const frames = [...mod.run({ parentMap: {}, ids: [] })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });
});
