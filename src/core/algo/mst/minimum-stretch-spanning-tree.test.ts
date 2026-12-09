/**
 * minimum-stretch-spanning-tree.test.ts – Tree validity, brute-force optimal
 * stretch lower bound, per-pair stretch ≥ 1, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-stretch-spanning-tree";

type WeightedEdge = [string, string, number];
interface Input {
    vertices: string[];
    edges: WeightedEdge[];
    maxPasses?: number;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

function graphDistances(data: Input): Map<string, number> {
    const dist = new Map<string, number>();
    for (const u of data.vertices) {
        for (const v of data.vertices) {
            dist.set(`${u}|${v}`, u === v ? 0 : Infinity);
        }
    }
    for (const [u, v, w] of data.edges) {
        if (w < (dist.get(`${u}|${v}`) ?? Infinity)) {
            dist.set(`${u}|${v}`, w);
            dist.set(`${v}|${u}`, w);
        }
    }
    for (const k of data.vertices) {
        for (const i of data.vertices) {
            for (const j of data.vertices) {
                const through = (dist.get(`${i}|${k}`) ?? Infinity) + (dist.get(`${k}|${j}`) ?? Infinity);
                if (through < (dist.get(`${i}|${j}`) ?? Infinity)) {
                    dist.set(`${i}|${j}`, through);
                }
            }
        }
    }
    return dist;
}

/** Max and average stretch of a tree given as edge indices. */
function stretchOf(data: Input, tree: number[]): { max: number; average: number } {
    const graph = graphDistances(data);
    const adj = new Map<string, string[]>(data.vertices.map((v) => [v, []]));
    for (const index of tree) {
        const [u, v] = data.edges[index] as WeightedEdge;
        adj.get(u)?.push(v);
        adj.get(v)?.push(u);
    }
    let max = 0;
    let sum = 0;
    let count = 0;
    for (const source of data.vertices) {
        const hop = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            for (const v of adj.get(u) ?? []) {
                if (!hop.has(v)) {
                    hop.set(v, (hop.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        for (const target of data.vertices) {
            if (source >= target) {
                continue;
            }
            const g = graph.get(`${source}|${target}`) ?? Infinity;
            if (!Number.isFinite(g) || g === 0) {
                continue;
            }
            const ratio = (hop.get(target) ?? Infinity) / g;
            max = Math.max(max, ratio);
            sum += ratio;
            count += 1;
        }
    }
    return { max, average: count > 0 ? sum / count : 0 };
}

function isSpanningTree(data: Input, tree: number[]): boolean {
    if (tree.length !== data.vertices.length - 1) {
        return false;
    }
    const parent = new Map(data.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while (parent.get(r) !== r) {
            r = parent.get(r) as string;
        }
        return r;
    };
    for (const index of tree) {
        const [u, v] = data.edges[index] as WeightedEdge;
        const ru = find(u);
        const rv = find(v);
        if (ru === rv) {
            return false;
        }
        parent.set(ru, rv);
    }
    return new Set(data.vertices.map(find)).size === 1;
}

/** Brute-force the minimum possible maximum stretch over all spanning trees. */
function optimalMaxStretch(data: Input): number {
    let best = Infinity;
    const total = 1 << data.edges.length;
    for (let mask = 0; mask < total; mask += 1) {
        const tree: number[] = [];
        for (let i = 0; i < data.edges.length; i += 1) {
            if ((mask >> i) & 1) {
                tree.push(i);
            }
        }
        if (tree.length !== data.vertices.length - 1 || !isSpanningTree(data, tree)) {
            continue;
        }
        best = Math.min(best, stretchOf(data, tree).max);
    }
    return best;
}

describe("MinimumStretchSpanningTree", () => {
    it("returns a valid spanning tree", () => {
        const frame = lastFrame();
        const tree = String(frame.meta.treeEdges)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(isSpanningTree(input, tree)).toBe(true);
    });

    it("reports the stretch of the tree it actually built", () => {
        const frame = lastFrame();
        const tree = String(frame.meta.treeEdges)
            .split(",")
            .filter(Boolean)
            .map(Number);
        const stats = stretchOf(input, tree);
        expect(Number(frame.meta.maxStretch)).toBeCloseTo(stats.max, 3);
        expect(Number(frame.meta.averageStretch)).toBeCloseTo(stats.average, 3);
    });

    it("is never better than the brute-force optimum and every pair has stretch ≥ 1", () => {
        const tree = String(lastFrame().meta.treeEdges)
            .split(",")
            .filter(Boolean)
            .map(Number);
        const stats = stretchOf(input, tree);
        expect(stats.max).toBeGreaterThanOrEqual(optimalMaxStretch(input) - 1e-9);
        expect(stats.max).toBeGreaterThanOrEqual(1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(3000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
