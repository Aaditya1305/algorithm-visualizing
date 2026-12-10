import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bisection from "./tree-minimum-bisection";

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
    return [...bisection.run(input)];
}

/** Brute force: enumerate every equal split and count crossing edges. */
function reference(task: Task): number {
    const n = task.ids.length;
    const half = Math.floor(n / 2);
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        let bits = 0;
        for (let i = 0; i < n; i += 1) {
            bits += (mask >> i) & 1;
        }
        if (bits !== half) {
            continue;
        }
        let cut = 0;
        for (const id of task.ids) {
            const parent = task.parentMap[id] ?? null;
            if (parent === null) {
                continue;
            }
            const a = task.ids.indexOf(id);
            const b = task.ids.indexOf(parent);
            if (((mask >> a) & 1) !== ((mask >> b) & 1)) {
                cut += 1;
            }
        }
        best = Math.min(best, cut);
    }
    return best;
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

describe("Tree Minimum Bisection", () => {
    it("matches brute force on random small trees", () => {
        let seed = 20260407;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 16; trial += 1) {
            const n = 2 + 2 * (rand() % 5);
            const ids = Array.from({ length: n }, (_, i) => String(i));
            const parentMap: Record<string, string | null> = { "0": null };
            for (let i = 1; i < n; i += 1) {
                parentMap[String(i)] = String(rand() % i);
            }
            const task: Task = { parentMap, ids };
            expect(collect(task).at(-1)?.meta.cut).toBe(reference(task));
        }
    });

    it("matches the closed forms for paths and stars", () => {
        for (let n = 2; n <= 10; n += 2) {
            expect(collect(path(n)).at(-1)?.meta.cut).toBe(1);
            expect(reference(path(n))).toBe(1);
        }
        for (let leaves = 1; leaves <= 7; leaves += 2) {
            const n = leaves + 1;
            expect(collect(star(leaves)).at(-1)?.meta.cut).toBe(n / 2);
            expect(reference(star(leaves))).toBe(n / 2);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(bisection.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(bisection.pseudocode!.length);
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
        expect(lines.size).toBe(bisection.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(bisection.defaultInput);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(bisection.defaultInput)));
    });
});
