import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-balance-path";

interface Task {
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: every simple start-to-target path, scored by max − min. */
function oracle(task: Task): number {
    if (task.start === task.target) return 0;
    let best = Infinity;
    const visited = new Set<string>([task.start]);
    const dfs = (u: string, lo: number, hi: number): void => {
        for (const [v, w] of task.graph[u] ?? []) {
            if (v === task.target) {
                best = Math.min(best, Math.max(hi, w) - Math.min(lo, w));
            } else if (!visited.has(v)) {
                visited.add(v);
                dfs(v, Math.min(lo, w), Math.max(hi, w));
                visited.delete(v);
            }
        }
    };
    dfs(task.start, Infinity, -Infinity);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Minimum Balance Path", () => {
    it("matches the oracle on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        const expected = oracle(task);
        expect(frames[frames.length - 1]?.meta["bestRange"]).toBe(
            Number.isFinite(expected) ? expected : -1,
        );
    });

    it("matches the oracle on random small digraphs", () => {
        const rand = seeded(97);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (trial % 3);
            const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number]>> = {};
            for (const name of names) graph[name] = [];
            for (const a of names) {
                for (const b of names) {
                    if (a !== b && rand() < 0.4) {
                        graph[a]?.push([b, 1 + Math.floor(rand() * 7)]);
                    }
                }
            }
            const task: Task = {
                graph,
                start: names[0] as string,
                target: names[n - 1] as string,
            };
            const frames = collect(task);
            checkFrames(frames);
            const expected = oracle(task);
            expect(frames[frames.length - 1]?.meta["bestRange"]).toBe(
                Number.isFinite(expected) ? expected : -1,
            );
        }
    });

    it("reports -1 when the target is unreachable", () => {
        const task: Task = { graph: { A: [["B", 1]], B: [] }, start: "A", target: "C" };
        const frames = collect(task);
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["bestRange"]).toBe(-1);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
