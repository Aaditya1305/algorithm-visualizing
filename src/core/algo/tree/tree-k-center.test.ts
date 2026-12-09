/**
 * tree-k-center.test.ts - Brute-force center-subset check, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-k-center";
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

function distances(adjacency: Map<string, string[]>, source: string): Map<string, number> {
    const distance = new Map<string, number>([[source, 0]]);
    const queue: string[] = [source];
    while (queue.length > 0) {
        const current = queue.shift();
        if (current === undefined) continue;
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!distance.has(neighbor)) {
                distance.set(neighbor, (distance.get(current) ?? 0) + 1);
                queue.push(neighbor);
            }
        }
    }
    return distance;
}

function combinations(vertices: string[], size: number): string[][] {
    const result: string[][] = [];
    const build = (start: number, picked: string[]): void => {
        if (picked.length === size) {
            result.push([...picked]);
            return;
        }
        for (let index = start; index < vertices.length; index += 1) {
            const vertex = vertices[index];
            if (vertex === undefined) continue;
            picked.push(vertex);
            build(index + 1, picked);
            picked.pop();
        }
    };
    build(0, []);
    return result;
}

function bruteForceRadius(parentMap: Parents, ids: string[], k: number): number {
    const adjacency = buildAdjacency(parentMap, ids);
    const allDistances = new Map(ids.map((id) => [id, distances(adjacency, id)]));
    let best = Number.POSITIVE_INFINITY;
    for (const centers of combinations(ids, Math.min(k, ids.length))) {
        let worst = 0;
        for (const vertex of ids) {
            let nearest = Number.POSITIVE_INFINITY;
            for (const center of centers) {
                nearest = Math.min(nearest, allDistances.get(center)?.get(vertex) ?? Number.POSITIVE_INFINITY);
            }
            worst = Math.max(worst, nearest);
        }
        best = Math.min(best, worst);
    }
    return best;
}

const CASES: Array<{ parentMap: Parents; ids: string[]; k: number }> = [
    { parentMap: { A: null, B: "A", C: "B", D: "C", E: "D", F: "E" }, ids: ["A", "B", "C", "D", "E", "F"], k: 1 },
    { parentMap: { A: null, B: "A", C: "B", D: "C", E: "D", F: "E" }, ids: ["A", "B", "C", "D", "E", "F"], k: 2 },
    { parentMap: { A: null, B: "A", C: "A", D: "A", E: "A", F: "A" }, ids: ["A", "B", "C", "D", "E", "F"], k: 2 },
    {
        parentMap: { A: null, B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        k: 2,
    },
    {
        parentMap: { A: null, B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
        k: 3,
    },
];

describe("Tree k-Center", () => {
    it("matches brute force over all center subsets", () => {
        for (const testCase of CASES) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["radius"]).toBe(bruteForceRadius(testCase.parentMap, testCase.ids, testCase.k));
        }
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
