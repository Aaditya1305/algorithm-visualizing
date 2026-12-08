/** k-best-spanning-trees.test.ts - Brute-force enumeration of spanning trees. */

import { describe, expect, it } from "vitest";
import mod from "./k-best-spanning-trees";

type WEdge = [string, string, number];

/** Enumerate every spanning tree by trying all (n-1)-edge subsets. */
function allSpanningTrees(vertices: string[], edges: WEdge[]): Array<{ edges: number[]; weight: number }> {
    const n = vertices.length;
    const m = edges.length;
    const out: Array<{ edges: number[]; weight: number }> = [];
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
        const chosen: number[] = [];
        let weight = 0;
        let ok = true;
        for (let i = 0; i < m; i += 1) {
            if (!(mask & (1 << i))) continue;
            const [u, v, w] = edges[i] as WEdge;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                ok = false;
                break;
            }
            parent.set(ru, rv);
            chosen.push(i);
            weight += w;
        }
        if (ok) out.push({ edges: chosen, weight });
    }
    return out.sort((a, b) => a.weight - b.weight);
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

describe("KBestSpanningTrees", () => {
    it("matches brute-force enumeration on random small graphs", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 10; trial += 1) {
            const n = 4 + Math.floor(rand() * 2);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: WEdge[] = [];
            // A random spanning tree keeps the graph connected.
            for (let v = 1; v < n; v += 1) {
                const u = Math.floor(rand() * v);
                edges.push([`V${u}`, `V${v}`, 1 + Math.floor(rand() * 7)]);
            }
            const extra = Math.floor(rand() * 3);
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`, 1 + Math.floor(rand() * 7)]);
            }
            const k = 1 + Math.floor(rand() * 6);
            const meta = lastFrame({ vertices, edges, k }).meta;
            const expected = allSpanningTrees(vertices, edges)
                .slice(0, k)
                .map((t) => t.weight);
            expect(meta.weights).toEqual(expected);

            const trees = meta.trees as string[];
            expect(new Set(trees).size).toBe(trees.length);
            expect(trees.length).toBe(Math.min(k, allSpanningTrees(vertices, edges).length));
        }
    });

    it("emits well-formed frames and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(2);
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
            edges: [["A", "B", 1]],
            k: 3,
        }).meta;
        expect(meta.weights).toEqual([]);
    });
});
