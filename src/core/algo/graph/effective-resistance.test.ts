/**
 * effective-resistance.test.ts – Brute-force, frame-shape, and determinism checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./effective-resistance";

type Edge = [string, string];

function uniqueEdges(adjacency: Record<string, string[]>): Edge[] {
    const seen = new Set<string>();
    const edges: Edge[] = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (u !== v && !seen.has(key)) {
                seen.add(key);
                edges.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    return edges;
}

function verticesOf(adjacency: Record<string, string[]>): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

/** Count spanning trees by enumerating edge subsets; `skip` removes one edge. */
function countSpanningTrees(vertices: string[], edges: Edge[], skip = -1): number {
    const usable = edges.filter((_, i) => i !== skip);
    const need = vertices.length - 1;
    const chosen: number[] = [];
    let total = 0;
    const walk = (start: number): void => {
        if (chosen.length === need) {
            const parent = new Map(vertices.map((v) => [v, v]));
            const find = (x: string): string => {
                let cursor = x;
                while (parent.get(cursor) !== cursor) {
                    cursor = parent.get(cursor) as string;
                }
                return cursor;
            };
            for (const i of chosen) {
                const [a, b] = usable[i] as Edge;
                const ra = find(a);
                const rb = find(b);
                if (ra === rb) {
                    return;
                }
                parent.set(ra, rb);
            }
            total += 1;
            return;
        }
        for (let i = start; i < usable.length; i += 1) {
            chosen.push(i);
            walk(i + 1);
            chosen.pop();
        }
    };
    walk(0);
    return total;
}

function bruteResistances(adjacency: Record<string, string[]>): Record<string, number> {
    const vertices = verticesOf(adjacency);
    const edges = uniqueEdges(adjacency);
    const tau = countSpanningTrees(vertices, edges);
    const result: Record<string, number> = {};
    edges.forEach(([u, v], i) => {
        const without = countSpanningTrees(vertices, edges, i);
        result[`${u}-${v}`] = tau === 0 ? Number.POSITIVE_INFINITY : 1 - without / tau;
    });
    return result;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Effective Resistance", () => {
    it("matches the spanning-tree formula on the default graph", () => {
        const input = mod.defaultInput as { graph: Record<string, string[]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const got = frames[frames.length - 1]?.meta["resistances"] as Record<string, number>;
        const expected = bruteResistances(input.graph);
        for (const [key, value] of Object.entries(expected)) {
            expect(got[key]).toBeCloseTo(value, 6);
        }
    });

    it("matches brute force on a random small connected graph", () => {
        let seed = 7;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const n = 4 + (trial % 3);
            const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, string[]> = Object.fromEntries(names.map((v) => [v, []]));
            for (let i = 1; i < n; i += 1) {
                const j = Math.floor(rand() * i);
                graph[names[i] as string]!.push(names[j] as string);
                graph[names[j] as string]!.push(names[i] as string);
            }
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() < 0.3) {
                        graph[names[i] as string]!.push(names[j] as string);
                        graph[names[j] as string]!.push(names[i] as string);
                    }
                }
            }
            const frames = [...mod.run({ graph })];
            checkFrames(frames);
            const got = frames[frames.length - 1]?.meta["resistances"] as Record<string, number>;
            const expected = bruteResistances(graph);
            for (const [key, value] of Object.entries(expected)) {
                expect(got[key]).toBeCloseTo(value, 6);
            }
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
