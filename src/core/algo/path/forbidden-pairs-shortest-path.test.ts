/**
 * forbidden-pairs-shortest-path.test.ts – Brute-force simple-path oracle,
 * frame shape, reachability, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./forbidden-pairs-shortest-path";

interface Task {
    edges: Array<[string, string, number]>;
    start: string;
    target: string;
    forbiddenPairs: Array<[string, string]>;
}

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

/** Enumerate every simple path and keep the cheapest one that respects the pairs. */
function bruteShortest(task: Task): number {
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const [u, v, w] of task.edges) {
        if (!adjacency.has(u)) adjacency.set(u, []);
        if (!adjacency.has(v)) adjacency.set(v, []);
        adjacency.get(u)?.push([v, w]);
        adjacency.get(v)?.push([u, w]);
    }
    let best = Infinity;
    const used = new Set([task.start]);
    const dfs = (vertex: string, cost: number): void => {
        if (vertex === task.target) {
            best = Math.min(best, cost);
            return;
        }
        for (const [next, weight] of adjacency.get(vertex) ?? []) {
            if (used.has(next)) continue;
            const blocked = task.forbiddenPairs.some(
                ([a, b]) =>
                    (a === next && used.has(b)) || (b === next && used.has(a)),
            );
            if (blocked) continue;
            used.add(next);
            dfs(next, cost + weight);
            used.delete(next);
        }
    };
    dfs(task.start, 0);
    return best;
}

describe("Shortest Path with Forbidden Pairs", () => {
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

    it("matches the brute-force shortest allowed simple path", () => {
        const task = mod.defaultInput as Task;
        expect(bruteShortest(task)).toBe(6);
        const last = frames().at(-1);
        expect(last?.meta.distance).toBe(6);
        expect(last?.meta.path).toBe("A→C→D");
    });

    it("reports an unreachable target when every exit is forbidden", () => {
        const input: Task = {
            edges: [
                ["A", "B", 1],
                ["B", "D", 1],
            ],
            start: "A",
            target: "D",
            forbiddenPairs: [["A", "B"]],
        };
        expect(bruteShortest(input)).toBe(Infinity);
        const last = frames(input).at(-1);
        expect(last?.meta.distance).toBe(-1);
    });
});
