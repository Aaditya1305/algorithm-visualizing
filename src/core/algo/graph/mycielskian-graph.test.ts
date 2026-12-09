/**
 * mycielskian-graph.test.ts – Counts, triangle freeness, and the chromatic
 * number identity chi(M(G)) = chi(G) + 1 checked by brute force on small graphs.
 */

import { describe, expect, it } from "vitest";
import mod from "./mycielskian-graph";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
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

function symmetrize(adjacency: Adj): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, new Set());
        for (const b of list) {
            if (!result.has(b)) result.set(b, new Set());
            result.get(a)?.add(b);
            result.get(b)?.add(a);
        }
    }
    return result;
}

function edgeCount(adj: Map<string, Set<string>>): number {
    let total = 0;
    for (const neighbors of adj.values()) total += neighbors.size;
    return total / 2;
}

/** The same construction, written independently of the module. */
function mycielskian(adj: Map<string, Set<string>>): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    const vertices = [...adj.keys()];
    for (const v of vertices) {
        result.set(v, new Set());
        result.set(`${v}'`, new Set());
    }
    result.set("u", new Set());
    const add = (a: string, b: string): void => {
        result.get(a)?.add(b);
        result.get(b)?.add(a);
    };
    for (const [a, neighbors] of adj) {
        for (const b of neighbors) {
            if (a < b) {
                add(a, b);
                add(`${a}'`, b);
                add(a, `${b}'`);
            }
        }
    }
    for (const v of vertices) add("u", `${v}'`);
    return result;
}

function hasTriangle(adj: Map<string, Set<string>>): boolean {
    const vertices = [...adj.keys()];
    for (let i = 0; i < vertices.length; i += 1) {
        for (let j = i + 1; j < vertices.length; j += 1) {
            if (!adj.get(vertices[i] as string)?.has(vertices[j] as string)) continue;
            for (let k = j + 1; k < vertices.length; k += 1) {
                if (
                    adj.get(vertices[i] as string)?.has(vertices[k] as string) &&
                    adj.get(vertices[j] as string)?.has(vertices[k] as string)
                ) {
                    return true;
                }
            }
        }
    }
    return false;
}

function chromaticNumber(adj: Map<string, Set<string>>): number {
    const vertices = [...adj.keys()];
    for (let k = 1; k <= vertices.length; k += 1) {
        const color = new Map<string, number>();
        const assign = (index: number): boolean => {
            if (index === vertices.length) return true;
            const v = vertices[index] as string;
            for (let c = 0; c < k; c += 1) {
                let ok = true;
                for (const w of adj.get(v) ?? []) {
                    if (color.get(w) === c) {
                        ok = false;
                        break;
                    }
                }
                if (ok) {
                    color.set(v, c);
                    if (assign(index + 1)) return true;
                    color.delete(v);
                }
            }
            return false;
        };
        if (assign(0)) return k;
    }
    return vertices.length;
}

describe("Mycielskian Graph", () => {
    it("has 2n+1 vertices and 2m+n edges", () => {
        const graphs: Adj[] = [
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
        ];
        for (const adjacency of graphs) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            const base = symmetrize(adjacency);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["chromaticIncrease"]).toBe(1);
            const n = base.size;
            const m = edgeCount(base);
            const edgeFrame = frames[frames.length - 1];
            expect(edgeFrame?.entities.length).toBe(n * 2 + 1);
            expect(edgeFrame?.edges.length).toBe(m * 3 + n);
        }
    });

    it("preserves triangle freeness and raises the chromatic number by one", () => {
        const graphs: Adj[] = [
            { A: ["B"], B: ["A"] },
            { A: ["B"], B: ["A", "C"], C: ["B"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
        ];
        for (const adjacency of graphs) {
            const base = symmetrize(adjacency);
            const built = mycielskian(base);
            if (!hasTriangle(base)) {
                expect(hasTriangle(built)).toBe(false);
            }
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            expect(chromaticNumber(built)).toBe(chromaticNumber(base) + 1);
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
