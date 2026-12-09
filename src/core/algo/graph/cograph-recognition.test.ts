import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import cograph from "./cograph-recognition";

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
    return [...cograph.run(input)];
}

function graph(labels: string[], pairs: Array<[string, string]>): Record<string, string[]> {
    const adjacency: Record<string, string[]> = {};
    for (const label of labels) {
        adjacency[label] = [];
    }
    for (const [a, b] of pairs) {
        adjacency[a]?.push(b);
        adjacency[b]?.push(a);
    }
    return adjacency;
}

/** Brute force: a graph is a cograph iff no four vertices induce a P4. */
function reference(labels: string[], pairs: Array<[string, string]>): boolean {
    const neighbors = new Map<string, Set<string>>(labels.map((label) => [label, new Set()]));
    for (const [a, b] of pairs) {
        neighbors.get(a)?.add(b);
        neighbors.get(b)?.add(a);
    }
    const n = labels.length;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            for (let k = j + 1; k < n; k += 1) {
                for (let l = k + 1; l < n; l += 1) {
                    const group = [labels[i], labels[j], labels[k], labels[l]] as string[];
                    let edges = 0;
                    const degree = new Map<string, number>(group.map((v) => [v, 0]));
                    for (let a = 0; a < 4; a += 1) {
                        for (let b = a + 1; b < 4; b += 1) {
                            if (neighbors.get(group[a] as string)?.has(group[b] as string)) {
                                edges += 1;
                                degree.set(
                                    group[a] as string,
                                    (degree.get(group[a] as string) ?? 0) + 1,
                                );
                                degree.set(
                                    group[b] as string,
                                    (degree.get(group[b] as string) ?? 0) + 1,
                                );
                            }
                        }
                    }
                    const degrees = [...degree.values()].sort((p, q) => p - q);
                    if (edges === 3 && degrees.join(",") === "1,1,2,2") {
                        return false;
                    }
                }
            }
        }
    }
    return true;
}

describe("Cograph Recognition", () => {
    it("matches the P4-free characterization on random small graphs", () => {
        let seed = 8080;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 24; trial += 1) {
            const n = 1 + (rand() % 7);
            const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const pairs: Array<[string, string]> = [];
            for (let i = 0; i < n; i += 1) {
                for (let j = i + 1; j < n; j += 1) {
                    if (rand() % 2 === 0) {
                        pairs.push([labels[i] as string, labels[j] as string]);
                    }
                }
            }
            const frames = collect({ graph: graph(labels, pairs) });
            expect(frames.at(-1)?.meta.cograph).toBe(reference(labels, pairs));
        }
    });

    it("rejects a P4 and accepts a cotree with one leaf per vertex", () => {
        const p4 = collect({
            graph: graph(
                ["A", "B", "C", "D"],
                [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                ],
            ),
        });
        expect(p4.at(-1)?.meta.cograph).toBe(false);

        const accepted = collect(cograph.defaultInput);
        const final = accepted.at(-1) as VisualFrame;
        expect(final.meta.cograph).toBe(true);
        const cotree = String(final.meta.cotree);
        expect(cotree.length).toBeGreaterThan(0);
        const leaves = cotree.split(/[(), ]+/).filter((token) => token.length === 1);
        expect(leaves.length).toBe(5);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(cograph.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(cograph.pseudocode!.length);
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
        expect(lines.size).toBe(cograph.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(cograph.defaultInput);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(cograph.defaultInput)));
    });
});
