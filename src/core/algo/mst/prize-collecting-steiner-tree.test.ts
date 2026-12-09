/**
 * prize-collecting-steiner-tree.test.ts - Edge-subset brute force, frame
 * shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./prize-collecting-steiner-tree";
import type { VisualFrame } from "@/types";

interface Input {
    vertices?: string[];
    root?: string;
    terminals?: Array<{ vertex: string; prize: number }>;
    edges?: Array<[string, string, number]>;
}

const defaults: Required<Input> = {
    vertices: ["A", "B", "C", "D", "E"],
    root: "A",
    terminals: [
        { vertex: "C", prize: 6 },
        { vertex: "D", prize: 5 },
        { vertex: "E", prize: 2 },
    ],
    edges: [
        ["A", "B", 2],
        ["B", "C", 1],
        ["B", "D", 6],
        ["C", "D", 2],
        ["D", "E", 3],
        ["A", "E", 9],
        ["B", "E", 4],
    ],
};

function bruteForce(input: Required<Input>): number {
    const index = new Map(input.vertices.map((vertex, i) => [vertex, i]));
    const m = input.edges.length;
    let best = Number.POSITIVE_INFINITY;
    for (let subset = 0; subset < 1 << m; subset += 1) {
        const parent = input.vertices.map((_, i) => i);
        const find = (x: number): number =>
            parent[x] === x ? x : (parent[x] = find(parent[x] as number));
        let cost = 0;
        for (let e = 0; e < m; e += 1) {
            if ((subset & (1 << e)) === 0) continue;
            const [a, b, w] = input.edges[e] as [string, string, number];
            cost += w;
            const ra = find(index.get(a) as number);
            const rb = find(index.get(b) as number);
            if (ra !== rb) parent[ra] = rb;
        }
        const rootComponent = find(index.get(input.root) as number);
        for (const terminal of input.terminals) {
            if (find(index.get(terminal.vertex) as number) !== rootComponent)
                cost += terminal.prize;
        }
        best = Math.min(best, cost);
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Prize-collecting Steiner tree", () => {
    it("matches the brute-force edge-subset optimum", () => {
        const frames = [...mod.run(defaults)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last.meta["best"]).toBe(bruteForce(defaults));
        expect((last.meta["steinerCost"] as number) + (last.meta["forfeited"] as number)).toBe(
            last.meta["best"],
        );
    });

    it("reconstructs a tree joining the root to every chosen terminal", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        const chosen = String(last.meta["chosen"]).split(",").filter(Boolean);
        const treeEdges = String(last.meta["treeEdges"]).split(",").filter(Boolean).map(Number);
        const parent = defaults.vertices.map((_, i) => i);
        const find = (x: number): number =>
            parent[x] === x ? x : (parent[x] = find(parent[x] as number));
        for (const edgeId of treeEdges) {
            const [a, b] = defaults.edges[edgeId] as [string, string, number];
            const ra = find(defaults.vertices.indexOf(a));
            const rb = find(defaults.vertices.indexOf(b));
            if (ra !== rb) parent[ra] = rb;
        }
        const rootComponent = find(defaults.vertices.indexOf(defaults.root));
        for (const terminal of chosen) {
            expect(find(defaults.vertices.indexOf(terminal))).toBe(rootComponent);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(defaults)]).toEqual([...mod.run(defaults)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
