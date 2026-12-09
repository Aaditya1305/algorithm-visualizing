/**
 * color-coding-simple-path.test.ts - Reported-path validity against a
 * brute-force longest simple path, frame shape, pseudocode coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./color-coding-simple-path";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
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

function longestSimplePath(adjacency: Adj): number {
    const vertices = [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])];
    const adj = new Map(vertices.map((v) => [v, (adjacency[v] ?? []).map(String)]));
    let best = 0;
    const dfs = (u: string, visited: Set<string>, length: number): void => {
        best = Math.max(best, length);
        for (const w of adj.get(u) ?? []) {
            if (!visited.has(w)) {
                visited.add(w);
                dfs(w, visited, length + 1);
                visited.delete(w);
            }
        }
    };
    for (const v of vertices) dfs(v, new Set([v]), 0);
    return best;
}

function checkPath(adjacency: Adj, path: string[]): void {
    expect(new Set(path).size).toBe(path.length);
    for (let i = 0; i + 1 < path.length; i += 1) {
        expect((adjacency[path[i]] ?? []).map(String)).toContain(path[i + 1]);
    }
}

describe("Color-Coding Simple Path", () => {
    it("only reports valid simple paths no longer than the brute-force optimum", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
        ];
        for (const graph of graphs) {
            const frames = [...mod.run({ graph, k: 3, seed: 7, iterations: 16 })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const path = String(meta?.["path"] ?? "")
                .split(",")
                .filter(Boolean);
            if (path.length > 0) {
                checkPath(graph, path);
                expect(path.length - 1).toBeLessThanOrEqual(longestSimplePath(graph));
            }
            expect(Number(meta?.["pathLength"])).toBeLessThanOrEqual(longestSimplePath(graph));
        }
    });

    it("finds a four-vertex path when one clearly exists", () => {
        const graph: Adj = {
            A: ["B", "C"],
            B: ["A", "D", "E"],
            C: ["A", "D"],
            D: ["B", "C", "E"],
            E: ["B", "D"],
        };
        const frames = [...mod.run({ graph, k: 3, seed: 7, iterations: 16 })];
        const meta = frames[frames.length - 1]?.meta;
        expect(meta?.["found"]).toBe(true);
        expect(Number(meta?.["pathLength"])).toBe(3);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed seed", () => {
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

    it("handles an empty graph", () => {
        const frames = [...mod.run({ graph: {} })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });
});
