/**
 * kidney-exchange.test.ts – Exact cycle-packing oracle by memoized recursion,
 * frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./kidney-exchange";

interface Task {
    vertices: string[];
    edges: Array<[string, string]>;
    maxCycleLength: number;
}

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

/** Maximum patients covered by vertex-disjoint cycles of bounded length. */
function bruteCovered(task: Task): number {
    const index = new Map(task.vertices.map((v, i) => [v, i]));
    const adjacency = new Map<string, string[]>(task.vertices.map((v) => [v, []]));
    for (const [u, v] of task.edges) adjacency.get(u)?.push(v);

    const memo = new Map<number, number>();
    const solve = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let low = 0;
        while (((mask >> low) & 1) === 0) low += 1;
        const root = task.vertices[low] as string;
        let best = solve(mask & ~(1 << low));
        const path = [root];
        const seen = new Set([root]);
        const dfs = (u: string): void => {
            for (const w of adjacency.get(u) ?? []) {
                if (w === root) {
                    if (path.length >= 2) {
                        const cycleMask = path.reduce(
                            (m, v) => m | (1 << (index.get(v) ?? 0)),
                            0,
                        );
                        best = Math.max(best, path.length + solve(mask ^ cycleMask));
                    }
                    continue;
                }
                if (path.length >= task.maxCycleLength) continue;
                if (seen.has(w)) continue;
                if (((mask >> (index.get(w) ?? 0)) & 1) === 0) continue;
                seen.add(w);
                path.push(w);
                dfs(w);
                path.pop();
                seen.delete(w);
            }
        };
        dfs(root);
        memo.set(mask, best);
        return best;
    };
    return solve((1 << task.vertices.length) - 1);
}

describe("Kidney Exchange", () => {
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

    it("matches the exact maximum cycle packing", () => {
        const task = mod.defaultInput as Task;
        const expected = bruteCovered(task);
        expect(expected).toBe(6);
        const last = frames().at(-1);
        expect(last?.meta.covered).toBe(expected);
    });

    it("respects the cycle-length cap", () => {
        const task = mod.defaultInput as Task;
        const capped = { ...task, maxCycleLength: 2 };
        const last = frames(capped).at(-1);
        expect(last?.meta.covered).toBe(bruteCovered(capped));
    });
});
