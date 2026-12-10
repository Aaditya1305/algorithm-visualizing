import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import hookLength from "./tree-hook-length-labelings";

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
}

function collect(input: unknown): VisualFrame[] {
    return [...hookLength.run(input)];
}

/** Brute force: try every assignment of labels 1..n and keep the heap orders. */
function reference(task: Task): number {
    const used = new Array<boolean>(task.ids.length).fill(false);
    const label = new Map<string, number>();
    let count = 0;
    const place = (index: number): void => {
        if (index === task.ids.length) {
            for (const id of task.ids) {
                const parent = task.parentMap[id] ?? null;
                if (parent !== null && (label.get(parent) as number) > (label.get(id) as number)) {
                    return;
                }
            }
            count += 1;
            return;
        }
        const id = task.ids[index] as string;
        for (let value = 1; value <= task.ids.length; value += 1) {
            if (used[value]) {
                continue;
            }
            used[value] = true;
            label.set(id, value);
            place(index + 1);
            used[value] = false;
        }
    };
    place(0);
    return count;
}

const path = (n: number): Task => {
    const ids = Array.from({ length: n }, (_, i) => String(i));
    const parentMap: Record<string, string | null> = { "0": null };
    for (let i = 1; i < n; i += 1) {
        parentMap[String(i)] = String(i - 1);
    }
    return { parentMap, ids };
};

const star = (leaves: number): Task => {
    const ids = ["c", ...Array.from({ length: leaves }, (_, i) => `l${i}`)];
    const parentMap: Record<string, string | null> = { c: null };
    for (let i = 0; i < leaves; i += 1) {
        parentMap[`l${i}`] = "c";
    }
    return { parentMap, ids };
};

function factorial(n: number): number {
    let value = 1;
    for (let i = 2; i <= n; i += 1) {
        value *= i;
    }
    return value;
}

describe("Tree Hook-Length Labelings", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260402;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 1 + (rand() % 7);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            expect(collect(task).at(-1)?.meta.count).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 1; n <= 7; n += 1) {
            expect(collect(path(n)).at(-1)?.meta.count).toBe(1);
            expect(reference(path(n))).toBe(1);
        }
        for (let leaves = 1; leaves <= 6; leaves += 1) {
            expect(collect(star(leaves)).at(-1)?.meta.count).toBe(factorial(leaves));
            expect(reference(star(leaves))).toBe(factorial(leaves));
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(hookLength.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(hookLength.pseudocode!.length);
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
        expect(lines.size).toBe(hookLength.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(hookLength.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(hookLength.defaultInput)));
    });
});
