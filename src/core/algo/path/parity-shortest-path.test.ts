import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./parity-shortest-path";

interface Task {
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
    parity: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function labelsOf(graph: Record<string, Array<[string, number]>>): string[] {
    return [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
}

/** Independent oracle: Bellman-Ford relaxation on the lifted (vertex, parity) graph. */
function oracle(task: Task): number {
    const labels = labelsOf(task.graph);
    const dist = new Map<string, number>();
    for (const v of labels) {
        dist.set(`${v}#0`, Infinity);
        dist.set(`${v}#1`, Infinity);
    }
    dist.set(`${task.start}#0`, 0);
    for (let round = 0; round < 2 * labels.length; round += 1) {
        let changed = false;
        for (const u of labels) {
            for (const [v, w] of task.graph[u] ?? []) {
                for (const p of [0, 1]) {
                    const from = dist.get(`${u}#${p}`) ?? Infinity;
                    if (from + w < (dist.get(`${v}#${1 - p}`) ?? Infinity)) {
                        dist.set(`${v}#${1 - p}`, from + w);
                        changed = true;
                    }
                }
            }
        }
        if (!changed) break;
    }
    return dist.get(`${task.target}#${task.parity}`) ?? Infinity;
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

describe("Parity Shortest Path", () => {
    it("matches the oracle on the default input for both parities", () => {
        const base = mod.defaultInput as Task;
        for (const parity of [0, 1]) {
            const task = { ...base, parity };
            const frames = collect(task);
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta["distance"] as number;
            const expected = oracle(task);
            expect(last).toBe(Number.isFinite(expected) ? expected : -1);
        }
    });

    it("matches the oracle on random small graphs", () => {
        const rand = seeded(7);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 3 + (trial % 3);
            const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const graph: Record<string, Array<[string, number]>> = {};
            for (const name of names) graph[name] = [];
            for (const a of names) {
                for (const b of names) {
                    if (a !== b && rand() < 0.4) {
                        graph[a]?.push([b, 1 + Math.floor(rand() * 5)]);
                    }
                }
            }
            const task: Task = {
                graph,
                start: names[0] as string,
                target: names[n - 1] as string,
                parity: trial % 2,
            };
            const frames = collect(task);
            checkFrames(frames);
            const got = frames[frames.length - 1]?.meta["distance"] as number;
            const expected = oracle(task);
            expect(got).toBe(Number.isFinite(expected) ? expected : -1);
        }
    });

    it("reports -1 when no path of the required parity exists", () => {
        const task: Task = {
            graph: { A: [["B", 1]], B: [] },
            start: "A",
            target: "B",
            parity: 0,
        };
        const frames = collect(task);
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["distance"]).toBe(-1);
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
