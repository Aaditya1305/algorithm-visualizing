import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import xorPathCount from "./tree-xor-path-count";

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
    weights: Record<string, number>;
    target: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...xorPathCount.run(input)];
}

/** Brute force: for every pair, walk the unique path and XOR its weights. */
function reference(task: Task): number {
    const adjacency = new Map<string, Array<{ to: string; weight: number }>>(
        task.ids.map((id) => [id, []]),
    );
    for (const id of task.ids) {
        const parent = task.parentMap[id] ?? null;
        if (parent !== null) {
            const weight = task.weights[id] ?? 0;
            adjacency.get(parent)?.push({ to: id, weight });
            adjacency.get(id)?.push({ to: parent, weight });
        }
    }
    let count = 0;
    for (let i = 0; i < task.ids.length; i += 1) {
        for (let j = i + 1; j < task.ids.length; j += 1) {
            const source = task.ids[i] as string;
            const target = task.ids[j] as string;
            const parent = new Map<string, string | null>([[source, null]]);
            const queue = [source];
            for (let q = 0; q < queue.length; q += 1) {
                const u = queue[q] as string;
                for (const entry of adjacency.get(u) ?? []) {
                    if (!parent.has(entry.to)) {
                        parent.set(entry.to, u);
                        queue.push(entry.to);
                    }
                }
            }
            let xor = 0;
            let cursor = target;
            while (parent.get(cursor) !== null) {
                const p = parent.get(cursor) as string;
                const edge = (adjacency.get(cursor) ?? []).find((entry) => entry.to === p);
                xor ^= edge?.weight ?? 0;
                cursor = p;
            }
            if (xor === task.target) {
                count += 1;
            }
        }
    }
    return count;
}

const pathTask = (n: number, zero: boolean): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    const weights: Record<string, number> = {};
    for (let i = 1; i < n; i += 1) {
        parentMap[String(i)] = String(i - 1);
        weights[String(i)] = zero ? 0 : i % 3;
    }
    return { parentMap, ids, weights, target: 0 };
};

describe("Tree XOR Path Count", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260403;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 1 + (rand() % 9);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            const weights: Record<string, number> = {};
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
                weights[String(i)] = rand() % 8;
            }
            const task: Task = { parentMap, ids, weights, target: rand() % 8 };
            expect(collect(task).at(-1)?.meta.answer).toBe(reference(task));
        }
    });

    it("counts every pair when all weights and the target are zero", () => {
        for (let n = 1; n <= 8; n += 1) {
            const task = pathTask(n, true);
            expect(collect(task).at(-1)?.meta.answer).toBe((n * (n - 1)) / 2);
            expect(reference(task)).toBe((n * (n - 1)) / 2);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(xorPathCount.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(xorPathCount.pseudocode!.length);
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
        expect(lines.size).toBe(xorPathCount.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(xorPathCount.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(xorPathCount.defaultInput)));
    });
});
