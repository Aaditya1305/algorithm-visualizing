/**
 * minimum-weight-cycle.test.ts – Brute-force cycle oracle, frame shape, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./minimum-weight-cycle";

const graph = (mod.defaultInput as { graph: Record<string, Array<[string, number]>> }).graph;
const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

/** Enumerate every simple cycle by depth-first search and keep the lightest. */
function bruteMinCycle(raw: Record<string, Array<[string, number]>>): number {
    const weight = new Map<string, number>();
    const vertices = new Set<string>();
    for (const [u, list] of Object.entries(raw)) {
        vertices.add(u);
        for (const [v, w] of list) {
            vertices.add(v);
            if (u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            weight.set(key, Math.min(weight.get(key) ?? Infinity, w));
        }
    }
    const neighbors = new Map<string, Array<[string, number]>>();
    for (const v of vertices) neighbors.set(v, []);
    for (const [key, w] of weight) {
        const [a, b] = key.split("|");
        if (!a || !b) continue;
        neighbors.get(a)?.push([b, w]);
        neighbors.get(b)?.push([a, w]);
    }
    const order = new Map([...vertices].sort().map((v, i) => [v, i]));
    let best = Infinity;
    for (const start of vertices) {
        const path = [start];
        const seen = new Set([start]);
        const dfs = (u: string, cost: number): void => {
            for (const [v, w] of neighbors.get(u) ?? []) {
                if (v === start) {
                    if (path.length >= 3) best = Math.min(best, cost + w);
                    continue;
                }
                if (seen.has(v)) continue;
                if ((order.get(v) ?? 0) < (order.get(start) ?? 0)) continue;
                seen.add(v);
                path.push(v);
                dfs(v, cost + w);
                path.pop();
                seen.delete(v);
            }
        };
        dfs(start, 0);
    }
    return best;
}

describe("Minimum Weight Cycle", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            referenced.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the brute-force lightest cycle", () => {
        const expected = bruteMinCycle(graph);
        const last = frames().at(-1);
        expect(expected).toBe(7);
        expect(last?.meta.best).toBe(expected);
    });
});
