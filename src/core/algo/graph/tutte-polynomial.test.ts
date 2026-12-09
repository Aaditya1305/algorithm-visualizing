import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import tutte from "./tutte-polynomial";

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

type Edge = [string, string];

function collect(input: unknown): VisualFrame[] {
    return [...tutte.run(input)];
}

function adjacencyFromEdges(vertices: string[], edges: Edge[]): Record<string, string[]> {
    const adjacency: Record<string, string[]> = {};
    for (const vertex of vertices) {
        adjacency[vertex] = [];
    }
    for (const [a, b] of edges) {
        adjacency[a]?.push(b);
        if (a !== b) {
            adjacency[b]?.push(a);
        }
    }
    return adjacency;
}

function components(vertices: string[], edges: Edge[]): number {
    const parent = new Map(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    let count = vertices.length;
    for (const [a, b] of edges) {
        if (a === b) {
            continue;
        }
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb) {
            parent.set(rb, ra);
            count -= 1;
        }
    }
    return count;
}

/** Subset expansion of the Tutte polynomial, straight from its definition. */
function reference(vertices: string[], edges: Edge[], x: number, y: number): number {
    const kE = components(vertices, edges);
    let sum = 0;
    for (let mask = 0; mask < 1 << edges.length; mask += 1) {
        const subset: Edge[] = [];
        for (let e = 0; e < edges.length; e += 1) {
            if (((mask >> e) & 1) === 1) {
                subset.push(edges[e] as Edge);
            }
        }
        const kA = components(vertices, subset);
        sum += Math.pow(x - 1, kA - kE) * Math.pow(y - 1, subset.length - vertices.length + kA);
    }
    return sum;
}

function evaluate(terms: number[][], x: number, y: number): number {
    let total = 0;
    for (const [i, j, coefficient] of terms) {
        total += (coefficient as number) * Math.pow(x, i as number) * Math.pow(y, j as number);
    }
    return total;
}

describe("Tutte Polynomial", () => {
    it("matches the subset expansion on random small multigraphs", () => {
        let seed = 424242;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const points: Array<[number, number]> = [
            [2, 3],
            [3, 1],
            [1, 2],
            [0, 1],
        ];
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 1 + (rand() % 5);
            const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const edges: Edge[] = [];
            const m = rand() % 7;
            for (let e = 0; e < m; e += 1) {
                const a = vertices[rand() % n] as string;
                const b = vertices[rand() % n] as string;
                edges.push(a <= b ? [a, b] : [b, a]);
            }
            const frames = collect({ graph: adjacencyFromEdges(vertices, edges) });
            const terms = frames.at(-1)?.meta.terms as number[][];
            for (const [x, y] of points) {
                expect(evaluate(terms, x, y)).toBe(reference(vertices, edges, x, y));
            }
        }
    });

    it("gives x^(n-1) on trees and x^3 + x^2 + x on a 4-cycle", () => {
        const treeEdges: Edge[] = [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
        ];
        const tree = collect({ graph: adjacencyFromEdges(["A", "B", "C", "D"], treeEdges) });
        const treeTerms = tree.at(-1)?.meta.terms as number[][];
        for (const [x, y] of [
            [2, 3],
            [5, 1],
        ] as Array<[number, number]>) {
            expect(evaluate(treeTerms, x, y)).toBe(Math.pow(x, 3));
        }

        const cycleEdges: Edge[] = [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "A"],
        ];
        const cycle = collect({ graph: adjacencyFromEdges(["A", "B", "C", "D"], cycleEdges) });
        const cycleTerms = cycle.at(-1)?.meta.terms as number[][];
        for (const [x, y] of [
            [2, 3],
            [4, 2],
        ] as Array<[number, number]>) {
            expect(evaluate(cycleTerms, x, y)).toBe(x * x * x + x * x + x + y);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(tutte.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(tutte.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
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
        expect(lines.size).toBe(tutte.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(tutte.defaultInput);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(tutte.defaultInput)));
    });
});
