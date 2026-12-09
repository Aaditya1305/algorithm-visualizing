/** maximum-leaf-spanning-tree.test.ts - Brute-force over all spanning trees. */

import { describe, expect, it } from "vitest";
import mod from "./maximum-leaf-spanning-tree";

type E = [string, string];

/** Maximum number of leaves over every spanning tree, by exhaustive enumeration. */
function bruteMaxLeaves(vertices: string[], edges: E[]): number {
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
            let r = parent.get(x) as string;
            if (r !== x) {
                r = find(r);
                parent.set(x, r);
            }
            return r;
        };
        const degree = new Map<string, number>(vertices.map((v) => [v, 0]));
        let ok = true;
        for (let i = 0; i < m; i += 1) {
            if (!(mask & (1 << i))) continue;
            const [u, v] = edges[i] as E;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                ok = false;
                break;
            }
            parent.set(ru, rv);
            degree.set(u, (degree.get(u) ?? 0) + 1);
            degree.set(v, (degree.get(v) ?? 0) + 1);
        }
        if (!ok) continue;
        const leaves = vertices.filter((v) => degree.get(v) === 1).length;
        best = Math.max(best, leaves);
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

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("MaximumLeafSpanningTree", () => {
    it("matches brute-force enumeration on random connected graphs", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 3 + Math.floor(rand() * 4);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: E[] = [];
            for (let v = 1; v < n; v += 1) {
                edges.push([`V${Math.floor(rand() * v)}`, `V${v}`]);
            }
            const extra = Math.floor(rand() * 3);
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`]);
            }
            const meta = lastFrame({ vertices, edges }).meta;
            expect(meta.leaves).toBe(bruteMaxLeaves(vertices, edges));
        }
    });

    it("returns a real spanning tree whose leaf count matches the report", () => {
        const meta = lastFrame(mod.defaultInput).meta;
        const treeEdges = meta.treeEdges as number[];
        const edges = (mod.defaultInput as { edges: E[] }).edges;
        const vertices = (mod.defaultInput as { vertices: string[] }).vertices;
        expect(treeEdges.length).toBe(vertices.length - 1);

        const parent = new Map<string, string>();
        const find = (x: string): string => {
            if (!parent.has(x)) parent.set(x, x);
            let r = parent.get(x) as string;
            if (r !== x) {
                r = find(r);
                parent.set(x, r);
            }
            return r;
        };
        const degree = new Map<string, number>(vertices.map((v) => [v, 0]));
        for (const e of treeEdges) {
            const [u, v] = edges[e] as E;
            expect(find(u)).not.toBe(find(v));
            parent.set(find(u), find(v));
            degree.set(u, (degree.get(u) ?? 0) + 1);
            degree.set(v, (degree.get(v) ?? 0) + 1);
        }
        const roots = new Set(vertices.map(find));
        expect(roots.size).toBe(1);
        expect(vertices.filter((v) => degree.get(v) === 1).length).toBe(meta.leaves);
    });

    it("emits well-formed frames and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(3);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
        });
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("reports a disconnected graph without crashing", () => {
        const meta = lastFrame({
            vertices: ["A", "B", "C"],
            edges: [["A", "B"]],
        }).meta;
        expect(meta.leaves).toBe(0);
    });
});
