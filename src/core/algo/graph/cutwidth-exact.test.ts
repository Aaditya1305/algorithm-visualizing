/**
 * cutwidth-exact.test.ts - Brute-force permutation check, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./cutwidth-exact";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function edgeList(adjacency: Adj): { vertices: string[]; edges: Array<[string, string]> } {
    const vertices = Object.keys(adjacency).sort();
    const seen = new Set<string>();
    const edges: Array<[string, string]> = [];
    for (const a of vertices) {
        for (const b of adjacency[a] ?? []) {
            if (!vertices.includes(b) || a === b) continue;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push([a, b]);
        }
    }
    return { vertices, edges };
}

function bruteForceCutwidth(adjacency: Adj): number {
    const { vertices, edges } = edgeList(adjacency);
    let best = Number.POSITIVE_INFINITY;

    const permute = (rest: string[], prefix: string[]): void => {
        if (rest.length === 0) {
            let worst = 0;
            for (let cut = 0; cut < prefix.length; cut += 1) {
                const inside = new Set(prefix.slice(0, cut + 1));
                let crossing = 0;
                for (const [a, b] of edges) {
                    if (inside.has(a) !== inside.has(b)) crossing += 1;
                }
                worst = Math.max(worst, crossing);
            }
            best = Math.min(best, worst);
            return;
        }
        for (let index = 0; index < rest.length; index += 1) {
            const next = [...rest];
            const [vertex] = next.splice(index, 1);
            permute(next, [...prefix, vertex ?? ""]);
        }
    };

    permute(vertices, []);
    return best;
}

const GRAPHS: Adj[] = [
    (mod.defaultInput as { adjacency: Adj }).adjacency,
    { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
    { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
    { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
    { A: ["B", "C", "D"], B: ["A", "C"], C: ["A", "B", "D"], D: ["A", "C"] },
];

describe("Cutwidth (Exact)", () => {
    it("matches brute force over all orderings", () => {
        for (const adjacency of GRAPHS) {
            const frames = [...mod.run({ adjacency })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            expect(meta?.["cutwidth"]).toBe(bruteForceCutwidth(adjacency));
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
