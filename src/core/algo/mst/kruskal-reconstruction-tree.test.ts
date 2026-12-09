/**
 * kruskal-reconstruction-tree.test.ts - Minimax brute force, tree size,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./kruskal-reconstruction-tree";
import type { VisualFrame } from "@/types";

const vertices = ["A", "B", "C", "D", "E", "F"];
const edges: Array<[string, string, number]> = [
    ["A", "B", 1],
    ["B", "C", 2],
    ["A", "C", 3],
    ["C", "D", 4],
    ["D", "E", 5],
    ["E", "F", 6],
    ["D", "F", 7],
];

function minimax(): Map<string, number> {
    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const dist = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => (i === j ? 0 : Number.POSITIVE_INFINITY)),
    );
    for (const [a, b, w] of edges) {
        const i = index.get(a) as number;
        const j = index.get(b) as number;
        dist[i]![j] = Math.min(dist[i]![j] as number, w);
        dist[j]![i] = Math.min(dist[j]![i] as number, w);
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = Math.max(dist[i]![k] as number, dist[k]![j] as number);
                if (through < (dist[i]![j] as number)) dist[i]![j] = through;
            }
        }
    }
    const result = new Map<string, number>();
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            result.set(`${vertices[i]}-${vertices[j]}`, dist[i]![j] as number);
        }
    }
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Kruskal reconstruction tree", () => {
    it("answers every pair with the minimax distance", () => {
        const expected = minimax();
        const queries = [...expected.keys()].map((pair) => pair.split("-") as [string, string]);
        const frames = [...mod.run({ vertices, edges, queries })];
        checkFrames(frames);
        const answers = frames.filter((frame) => typeof frame.meta["bottleneck"] === "number");
        expect(answers.length).toBe(queries.length);
        for (const frame of answers) {
            const pair = frame.meta["query"] as string;
            expect(frame.meta["bottleneck"]).toBe(expected.get(pair));
        }
    });

    it("builds a tree with 2V-1 nodes and V-1 merges", () => {
        const frames = [...mod.run({ vertices, edges, queries: [] })];
        const last = frames[frames.length - 1];
        expect(last.meta["nodes"]).toBe(2 * vertices.length - 1);
        expect(last.meta["merges"]).toBe(vertices.length - 1);
        expect(last.meta["connected"]).toBe(true);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
