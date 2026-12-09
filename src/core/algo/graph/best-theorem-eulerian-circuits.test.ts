import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import best from "./best-theorem-eulerian-circuits";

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
    return [...best.run(input)];
}

/** Rebuild the arc list the same way the module does: sorted labels, adjacency order. */
function arcsOf(graph: Record<string, string[]>): Array<[string, string]> {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const seen = new Set<string>();
    const arcs: Array<[string, string]> = [];
    for (const u of labels) {
        for (const v of graph[u] ?? []) {
            if (u === v) {
                continue;
            }
            const k = `${u}->${v}`;
            if (!seen.has(k)) {
                seen.add(k);
                arcs.push([u, v]);
            }
        }
    }
    return arcs;
}

/** Brute force: enumerate arc sequences that start with arc 0 and close. */
function countCircuits(arcs: Array<[string, string]>): number {
    const start = arcs[0]?.[0];
    const used = arcs.map(() => false);
    used[0] = true;
    const outgoing = new Map<string, number[]>();
    arcs.forEach(([u], i) => {
        const list = outgoing.get(u) ?? [];
        list.push(i);
        outgoing.set(u, list);
    });
    let count = 0;
    const walk = (at: string, depth: number): void => {
        if (depth === arcs.length) {
            if (at === start) {
                count += 1;
            }
            return;
        }
        for (const i of outgoing.get(at) ?? []) {
            if (used[i]) {
                continue;
            }
            used[i] = true;
            walk(arcs[i]?.[1] ?? at, depth + 1);
            used[i] = false;
        }
    };
    walk(arcs[0]?.[1] ?? "", 1);
    return count;
}

const CASES: Array<{ name: string; graph: Record<string, string[]> }> = [
    { name: "complete digraph K3", graph: { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] } },
    {
        name: "figure eight",
        graph: { A: ["B", "D"], B: ["C"], C: ["A"], D: ["E"], E: ["A"] },
    },
    { name: "directed 4-cycle", graph: { A: ["B"], B: ["C"], C: ["D"], D: ["A"] } },
    { name: "two lobes at A", graph: { A: ["B", "C"], B: ["A"], C: ["A"] } },
];

describe("Counting Eulerian Circuits (BEST)", () => {
    it("matches brute-force enumeration on small Eulerian digraphs", () => {
        for (const { graph } of CASES) {
            const arcs = arcsOf(graph);
            const frames = collect({ graph });
            const last = frames[frames.length - 1];
            expect(last?.meta.eulerian).toBe(true);
            expect(last?.meta.count).toBe(countCircuits(arcs));
        }
    });

    it("reports zero for a non-Eulerian graph", () => {
        const frames = collect({ graph: { A: ["B"], B: ["C"] } });
        const last = frames[frames.length - 1];
        expect(last?.meta.eulerian).toBe(false);
        expect(last?.meta.count).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(best.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(best.pseudocode!.length);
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
        expect(lines.size).toBe(best.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(best.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(best.defaultInput))).toBe(
            JSON.stringify(collect(best.defaultInput)),
        );
    });
});
