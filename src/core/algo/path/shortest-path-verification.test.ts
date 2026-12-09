/**
 * shortest-path-verification.test.ts – Property checks.
 *
 * True Dijkstra distances must be accepted, and small corruptions must be
 * rejected. A tight cycle disconnected from the source is the tricky case.
 */

import { describe, expect, it } from "vitest";
import verification from "./shortest-path-verification";

function collect(input: unknown) {
    return [...verification.run(input)];
}

function dijkstra(
    graph: Record<string, Array<[string, number]>>,
    source: string,
): Record<string, number> {
    const dist = new Map<string, number>(Object.keys(graph).map((v) => [v, Infinity]));
    dist.set(source, 0);
    const done = new Set<string>();
    while (done.size < Object.keys(graph).length) {
        let u: string | null = null;
        let best = Infinity;
        for (const [v, d] of dist) {
            if (!done.has(v) && d < best) {
                best = d;
                u = v;
            }
        }
        if (u === null) break;
        done.add(u);
        for (const [v, w] of graph[u] ?? []) {
            if (best + w < (dist.get(v) ?? Infinity)) dist.set(v, best + w);
        }
    }
    return Object.fromEntries([...dist].filter(([, d]) => d < Infinity));
}

describe("ShortestPathVerification", () => {
    it("yields well-formed frames that terminate", () => {
        const frames = collect(verification.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            const pseudo = verification.pseudocode ?? [];
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect(verification.defaultInput).map((f) => f.codeLineNumber));
        const pseudo = verification.pseudocode ?? [];
        for (let line = 0; line < pseudo.length; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("accepts true distances and rejects a lowered label", () => {
        const graph: Record<string, Array<[string, number]>> = {
            A: [
                ["B", 2],
                ["C", 5],
            ],
            B: [
                ["C", 1],
                ["D", 4],
            ],
            C: [["D", 1]],
            D: [],
        };
        const trueDist = dijkstra(graph, "A");
        const accepted = collect({ graph, source: "A", dist: trueDist });
        expect(accepted[accepted.length - 1]?.meta.valid).toBe(true);

        const corrupted = { ...trueDist, D: (trueDist.D ?? 0) - 1 };
        const rejected = collect({ graph, source: "A", dist: corrupted });
        expect(rejected[rejected.length - 1]?.meta.valid).toBe(false);
    });

    it("rejects a tight cycle that the source cannot reach", () => {
        const graph: Record<string, Array<[string, number]>> = {
            S: [],
            A: [["B", 0]],
            B: [["A", 0]],
        };
        const frames = collect({ graph, source: "S", dist: { S: 0, A: 5, B: 5 } });
        expect(frames[frames.length - 1]?.meta.valid).toBe(false);
    });

    it("accepts Dijkstra distances on random graphs", () => {
        let state = 424242;
        const random = (): number => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state;
        };
        for (let trial = 0; trial < 5; trial += 1) {
            const n = 4;
            const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number]>> = Object.fromEntries(
                labels.map((label) => [label, [] as Array<[string, number]>]),
            );
            for (let i = 0; i < n; i += 1) {
                for (let j = 0; j < n; j += 1) {
                    if (i !== j && random() % 3 !== 0) {
                        const a = labels[i] as string;
                        const b = labels[j] as string;
                        graph[a]?.push([b, 1 + (random() % 6)]);
                    }
                }
            }
            const source = labels[0] as string;
            const frames = collect({ graph, source, dist: dijkstra(graph, source) });
            expect(frames[frames.length - 1]?.meta.valid).toBe(true);
        }
    });

    it("is deterministic for the same input", () => {
        const first = collect(verification.defaultInput);
        const second = collect(verification.defaultInput);
        expect(second.map((f) => f.description)).toEqual(first.map((f) => f.description));
    });
});
