/**
 * ghs-distributed-mst.test.ts – Property checks for GHS Distributed MST.
 *
 * The distributed merge sequence must produce the same total weight as a
 * centralized Kruskal reference on every connected input.
 */

import { describe, expect, it } from "vitest";
import ghs from "./ghs-distributed-mst";

function collect(input: unknown) {
    return [...ghs.run(input)];
}

function kruskal(vertices: string[], edges: Array<[string, string, number]>): number {
    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        const p = parent.get(x) ?? x;
        if (p === x) return x;
        const root = find(p);
        parent.set(x, root);
        return root;
    };
    let total = 0;
    for (const [a, b, w] of [...edges].sort((p, q) => p[2] - q[2])) {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(ra, rb);
            total += w;
        }
    }
    return total;
}

describe("GhsDistributedMst", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(ghs.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            const pseudo = ghs.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(ghs.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = ghs.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("matches Kruskal on random connected graphs", () => {
        let state = 987654321;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const n = 4 + (trial % 3);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Array<[string, string, number]> = [];
            // A random spanning tree guarantees connectivity.
            for (let i = 1; i < n; i += 1) {
                const j = random() % i;
                edges.push([vertices[j] as string, vertices[i] as string, 1 + (random() % 9)]);
            }
            for (let extra = 0; extra < n; extra += 1) {
                const a = random() % n;
                const b = random() % n;
                if (a !== b) {
                    edges.push([vertices[a] as string, vertices[b] as string, 1 + (random() % 9)]);
                }
            }
            const frames = collect({ vertices, edges });
            const last = frames[frames.length - 1];
            expect(last?.meta.totalWeight).toBe(kruskal(vertices, edges));
            expect(last?.meta.fragments).toBe(1);
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(ghs.defaultInput);
        const second = collect(ghs.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
    });
});
