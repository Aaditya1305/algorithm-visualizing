/**
 * minimum-labeling-spanning-tree.test.ts – Brute force over spanning trees,
 * tree validity, disconnected input, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-labeling-spanning-tree";

type E = [string, string, string];

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Minimum number of distinct labels over all spanning trees, or -1. */
function bruteMinLabels(vertices: string[], edges: E[]): number {
    const n = vertices.length;
    const m = edges.length;
    let best = -1;
    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let i = 0; i < m; i += 1) if (mask & (1 << i)) bits += 1;
        if (bits !== n - 1) continue;
        const parent = new Map<string, string>();
        const find = (x: string): string => {
            if (!parent.has(x)) parent.set(x, x);
            const r = parent.get(x) as string;
            if (r === x) return r;
            const root = find(r);
            parent.set(x, root);
            return root;
        };
        let ok = true;
        const labels = new Set<string>();
        for (let i = 0; i < m; i += 1) {
            if (!(mask & (1 << i))) continue;
            const [u, v, label] = edges[i] as E;
            if (find(u) === find(v)) {
                ok = false;
                break;
            }
            parent.set(find(u), find(v));
            labels.add(label);
        }
        if (!ok) continue;
        const roots = new Set(vertices.map(find));
        if (roots.size !== 1) continue;
        const count = labels.size;
        if (best === -1 || count < best) best = count;
    }
    return best;
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

describe("MinimumLabelingSpanningTree", () => {
    it("matches brute force on the default graph", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: E[] };
        expect(lastFrame(input).meta.labelCount).toBe(
            bruteMinLabels(input.vertices, input.edges),
        );
    });

    it("matches brute force on random small labeled graphs", () => {
        const rand = makeRandom(20261208);
        const palette = ["red", "blue", "green", "gold"];
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 3 + Math.floor(rand() * 3);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: E[] = [];
            for (let v = 1; v < n; v += 1) {
                edges.push([
                    `V${Math.floor(rand() * v)}`,
                    `V${v}`,
                    palette[Math.floor(rand() * palette.length)] as string,
                ]);
            }
            const extra = Math.floor(rand() * 3);
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`, palette[Math.floor(rand() * palette.length)] as string]);
            }
            expect(lastFrame({ vertices, edges }).meta.labelCount).toBe(
                bruteMinLabels(vertices, edges),
            );
        }
    });

    it("returns a real spanning tree using the reported labels", () => {
        const input = mod.defaultInput as { vertices: string[]; edges: E[] };
        const meta = lastFrame(input).meta;
        const tree = meta.treeEdges as number[];
        const labels = meta.labels as string[];
        expect(tree).toHaveLength(input.vertices.length - 1);
        const parent = new Map<string, string>();
        const find = (x: string): string => {
            if (!parent.has(x)) parent.set(x, x);
            const r = parent.get(x) as string;
            if (r === x) return r;
            const root = find(r);
            parent.set(x, root);
            return root;
        };
        const used = new Set<string>();
        for (const i of tree) {
            const [u, v, label] = input.edges[i] as E;
            expect(find(u)).not.toBe(find(v));
            parent.set(find(u), find(v));
            used.add(label);
        }
        expect(new Set(input.vertices.map(find)).size).toBe(1);
        expect([...used].sort()).toEqual([...labels].sort());
    });

    it("reports a disconnected graph without crashing", () => {
        const meta = lastFrame({
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", "red"],
                ["B", "C", "blue"],
            ],
            // vertex set is connected here; drop an edge to make it disconnected
        }).meta;
        // The graph above is connected, so it must find a 2-label tree.
        expect(meta.labelCount).toBe(2);
        const disconnected = lastFrame({
            vertices: ["A", "B", "C"],
            edges: [["A", "B", "red"]],
        }).meta;
        expect(disconnected.labelCount).toBe(-1);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(5);
            expect(frame.edges).toHaveLength(7);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
