import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bandwidthExact from "./bandwidth-exact";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

/** Independent brute force: try every ordering and keep the smallest max stretch. */
function referenceBandwidth(n: number, edges: Array<[number, number]>): number {
    const perm = Array.from({ length: n }, (_, i) => i);
    const pos = Array<number>(n).fill(0);
    let best = Number.POSITIVE_INFINITY;
    const visit = (depth: number): void => {
        if (depth === n) {
            let stretch = 0;
            for (const [u, v] of edges) {
                stretch = Math.max(stretch, Math.abs(pos[u] - pos[v]));
            }
            best = Math.min(best, stretch);
            return;
        }
        for (let i = depth; i < n; i += 1) {
            const swap = perm[depth] as number;
            perm[depth] = perm[i] as number;
            perm[i] = swap;
            pos[perm[depth] as number] = depth;
            visit(depth + 1);
            const back = perm[depth] as number;
            perm[depth] = perm[i] as number;
            perm[i] = back;
        }
    };
    visit(0);
    return best;
}

function collect(input: unknown): VisualFrame[] {
    return [...bandwidthExact.run(input)];
}

function graphFrom(n: number, edges: Array<[number, number]>): Record<string, string[]> {
    const graph: Record<string, string[]> = {};
    for (let i = 0; i < n; i += 1) {
        graph[`v${i}`] = [];
    }
    for (const [u, v] of edges) {
        graph[`v${u}`]?.push(`v${v}`);
        graph[`v${v}`]?.push(`v${u}`);
    }
    return graph;
}

describe("Exact Graph Bandwidth", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 12345;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 3 + (rand() % 4);
            const edges: Array<[number, number]> = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() % 2 === 0) {
                        edges.push([u, v]);
                    }
                }
            }
            const frames = collect({ graph: graphFrom(n, edges) });
            const last = frames[frames.length - 1];
            expect(last).toBeDefined();
            expect(last?.meta.bandwidth).toBe(referenceBandwidth(n, edges));
            const order = last?.meta.order as string[];
            expect(order).toHaveLength(n);
            expect(new Set(order).size).toBe(n);
            const index = new Map(order.map((label, i) => [label, i]));
            let stretch = 0;
            for (const [u, v] of edges) {
                stretch = Math.max(
                    stretch,
                    Math.abs((index.get(`v${u}`) ?? 0) - (index.get(`v${v}`) ?? 0)),
                );
            }
            expect(stretch).toBe(last?.meta.bandwidth);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(bandwidthExact.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(bandwidthExact.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(bandwidthExact.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(bandwidthExact.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(bandwidthExact.defaultInput))).toBe(
            JSON.stringify(collect(bandwidthExact.defaultInput)),
        );
    });
});
