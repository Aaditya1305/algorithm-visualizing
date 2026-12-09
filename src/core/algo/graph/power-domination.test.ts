import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import powerDomination from "./power-domination";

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

function collect(input: unknown): VisualFrame[] {
    return [...powerDomination.run(input)];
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

function neighbors(n: number, edges: Array<[number, number]>): number[][] {
    const adj: number[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
        adj[u]?.push(v);
        adj[v]?.push(u);
    }
    return adj.map((list) => [...new Set(list)]);
}

function isPowerDominating(adj: number[][], subset: number[]): boolean {
    const colored = new Set<number>(subset);
    for (const s of subset) {
        for (const w of adj[s] ?? []) {
            colored.add(w);
        }
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (let v = 0; v < adj.length; v += 1) {
            if (!colored.has(v)) {
                continue;
            }
            const uncolored = (adj[v] ?? []).filter((w) => !colored.has(w));
            if (uncolored.length === 1) {
                colored.add(uncolored[0] as number);
                changed = true;
            }
        }
    }
    return colored.size === adj.length;
}

function referenceGamma(adj: number[][]): number {
    const n = adj.length;
    for (let k = 0; k <= n; k += 1) {
        for (let mask = 0; mask < 1 << n; mask += 1) {
            let bits = 0;
            for (let m = mask; m > 0; m >>= 1) {
                bits += m & 1;
            }
            if (bits !== k) {
                continue;
            }
            const subset: number[] = [];
            for (let i = 0; i < n; i += 1) {
                if ((mask >> i) & 1) {
                    subset.push(i);
                }
            }
            if (isPowerDominating(adj, subset)) {
                return k;
            }
        }
    }
    return n;
}

describe("Power Domination Number", () => {
    it("matches brute force on random small graphs", () => {
        let seed = 777;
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
            expect(last?.meta.powerDominationNumber).toBe(referenceGamma(neighbors(n, edges)));
        }
    });

    it("reports a witness set that really power dominates", () => {
        const frames = collect(powerDomination.defaultInput);
        const last = frames[frames.length - 1];
        const witness = (last?.meta.witness as string[]) ?? [];
        const graph = (powerDomination.defaultInput as { graph: Record<string, string[]> }).graph;
        const labels = Object.keys(graph);
        const adj = labels.map((v) => (graph[v] ?? []).map((w) => labels.indexOf(w)));
        const subset = witness.map((v) => labels.indexOf(v));
        expect(isPowerDominating(adj, subset)).toBe(true);
        expect(witness.length).toBe(last?.meta.powerDominationNumber);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(powerDomination.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(powerDomination.pseudocode!.length);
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
        expect(lines.size).toBe(powerDomination.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(powerDomination.defaultInput).length;
        expect(count).toBeLessThan(20000);
        expect(JSON.stringify(collect(powerDomination.defaultInput))).toBe(
            JSON.stringify(collect(powerDomination.defaultInput)),
        );
    });
});
