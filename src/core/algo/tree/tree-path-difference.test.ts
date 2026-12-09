import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import treePathDifference from "./tree-path-difference";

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

interface Task {
    parentMap: Record<string, string | null>;
    ids: string[];
    paths: Array<[string, string]>;
}

function collect(input: unknown): VisualFrame[] {
    return [...treePathDifference.run(input)];
}

/** Independent reference: climb to the LCA and mark every vertex on the path. */
function referenceCounts(task: Task): Record<string, number> {
    const parentOf = new Map<string, string | null>();
    for (const id of task.ids) {
        parentOf.set(id, task.parentMap[id] ?? null);
    }
    const depth = new Map<string, number>();
    for (const id of task.ids) {
        let d = 0;
        let x: string | null = id;
        while (x !== null && parentOf.has(x)) {
            d += 1;
            x = parentOf.get(x) ?? null;
        }
        depth.set(id, d);
    }
    const lca = (a: string, b: string): string => {
        let x = a;
        let y = b;
        while ((depth.get(x) ?? 0) > (depth.get(y) ?? 0)) x = parentOf.get(x) ?? x;
        while ((depth.get(y) ?? 0) > (depth.get(x) ?? 0)) y = parentOf.get(y) ?? y;
        while (x !== y) {
            x = parentOf.get(x) ?? x;
            y = parentOf.get(y) ?? y;
        }
        return x;
    };
    const counts: Record<string, number> = {};
    for (const id of task.ids) counts[id] = 0;
    for (const [u, v] of task.paths) {
        const w = lca(u, v);
        let x = u;
        while (x !== w) {
            counts[x] = (counts[x] ?? 0) + 1;
            x = parentOf.get(x) ?? w;
        }
        counts[w] = (counts[w] ?? 0) + 1;
        let y = v;
        while (y !== w) {
            counts[y] = (counts[y] ?? 0) + 1;
            y = parentOf.get(y) ?? w;
        }
    }
    return counts;
}

describe("Tree Path Difference", () => {
    it("matches the brute-force path throughput", () => {
        const task = treePathDifference.defaultInput as Task;
        const frames = collect(task);
        expect(frames[frames.length - 1]?.meta.counts).toEqual(referenceCounts(task));
    });

    it("matches brute force on random trees and paths", () => {
        let seed = 31337;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 2 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const paths: Array<[string, string]> = [];
            const q = 1 + (rand() % 6);
            for (let i = 0; i < q; i += 1) {
                paths.push([String(rand() % n), String(rand() % n)]);
            }
            const input: Task = { parentMap, ids, paths };
            const frames = collect(input);
            expect(frames[frames.length - 1]?.meta.counts).toEqual(referenceCounts(input));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(treePathDifference.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(treePathDifference.pseudocode!.length);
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
        expect(lines.size).toBe(treePathDifference.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const count = collect(treePathDifference.defaultInput).length;
        expect(count).toBeLessThan(5000);
        expect(JSON.stringify(collect(treePathDifference.defaultInput))).toBe(
            JSON.stringify(collect(treePathDifference.defaultInput)),
        );
    });
});
