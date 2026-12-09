/**
 * planar-min-cut-duality.test.ts – Minimum cut against brute force, cut
 * validity, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./planar-min-cut-duality";

type PrimalEdge = [string, string, number];
interface Input {
    vertices: string[];
    edges: PrimalEdge[];
    rotation: Record<string, string[]>;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

/** Brute-force the minimum cut by enumerating vertex subsets, fixing vertex 0. */
function bruteForce(data: Input): number {
    const n = data.vertices.length;
    let best = Infinity;
    for (let mask = 1; mask < (1 << n) - 1; mask += 1) {
        if ((mask & 1) === 0) {
            continue;
        }
        let weight = 0;
        for (const [u, v, w] of data.edges) {
            const iu = data.vertices.indexOf(u);
            const iv = data.vertices.indexOf(v);
            if (((mask >> iu) & 1) !== ((mask >> iv) & 1)) {
                weight += w;
            }
        }
        best = Math.min(best, weight);
    }
    return best;
}

function componentsWithout(data: Input, removed: Set<number>): number {
    const parent = new Map(data.vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let r = x;
        while (parent.get(r) !== r) {
            r = parent.get(r) as string;
        }
        return r;
    };
    data.edges.forEach(([u, v], index) => {
        if (removed.has(index)) {
            return;
        }
        const ru = find(u);
        const rv = find(v);
        if (ru !== rv) {
            parent.set(ru, rv);
        }
    });
    return new Set(data.vertices.map(find)).size;
}

describe("PlanarMinimumCutDuality", () => {
    it("matches the brute-force minimum cut", () => {
        expect(Number(lastFrame().meta.bestCut)).toBe(bruteForce(input));
    });

    it("reports a real cut whose weight matches the optimum", () => {
        const frame = lastFrame();
        const cut = frame.meta.cutIndices as number[];
        expect(cut.length).toBeGreaterThan(0);
        const weight = cut.reduce((sum, index) => sum + (input.edges[index]?.[2] ?? 0), 0);
        expect(weight).toBe(Number(frame.meta.bestCut));
        expect(componentsWithout(input, new Set(cut))).toBeGreaterThan(1);
    });

    it("handles a graph with a bridge", () => {
        const data: Input = {
            vertices: ["0", "1", "2"],
            edges: [
                ["0", "1", 5],
                ["1", "2", 3],
            ],
            rotation: { "0": ["1"], "1": ["0", "2"], "2": ["1"] },
        };
        const frame = lastFrame(data);
        expect(Number(frame.meta.bestCut)).toBe(bruteForce(data));
        expect(Number(frame.meta.bestCut)).toBe(3);
        const cut = frame.meta.cutIndices as number[];
        expect(componentsWithout(data, new Set(cut))).toBeGreaterThan(1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(3000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
