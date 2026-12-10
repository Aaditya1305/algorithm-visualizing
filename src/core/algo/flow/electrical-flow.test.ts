import { describe, expect, it } from "vitest";
import type { MetaValue, VisualFrame } from "@/types";
import mod from "./electrical-flow";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
    current: number;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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

/** Independent check: Ohm's law plus Kirchhoff's current law from the reported potentials. */
function checkPhysics(task: Task, meta: Record<string, MetaValue>): void {
    const phi = meta["potentials"] as Record<string, number>;
    const injected = new Map<string, number>(task.vertices.map((v) => [v, 0]));
    injected.set(task.source, (injected.get(task.source) ?? 0) + task.current);
    injected.set(task.sink, (injected.get(task.sink) ?? 0) - task.current);
    expect(phi[task.sink]).toBeCloseTo(0, 9);
    const net = new Map<string, number>(task.vertices.map((v) => [v, 0]));
    for (const [u, v, c] of task.edges) {
        const flow = c * ((phi[u] as number) - (phi[v] as number));
        net.set(u, (net.get(u) ?? 0) + flow);
        net.set(v, (net.get(v) ?? 0) - flow);
    }
    for (const v of task.vertices) {
        expect(net.get(v) ?? 0).toBeCloseTo(injected.get(v) ?? 0, 6);
    }
    expect(meta["residual"] as number).toBeLessThan(1e-6);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomNetwork(rand: () => number, n: number, current: number): Task {
    const vertices = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const edges: Array<[string, string, number]> = [];
    for (let i = 0; i + 1 < n; i += 1) {
        edges.push([vertices[i] as string, vertices[i + 1] as string, 1 + Math.floor(rand() * 5)]);
    }
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 2; j < n; j += 1) {
            if (rand() < 0.4) {
                edges.push([
                    vertices[i] as string,
                    vertices[j] as string,
                    1 + Math.floor(rand() * 5),
                ]);
            }
        }
    }
    return {
        vertices,
        edges,
        source: vertices[0] as string,
        sink: vertices[n - 1] as string,
        current,
    };
}

describe("Electrical Flow", () => {
    it("solves the default network", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        checkPhysics(task, frames[frames.length - 1]?.meta ?? {});
    });

    it("satisfies Ohm's law and Kirchhoff's current law on random networks", () => {
        const rand = seeded(101);
        for (let trial = 0; trial < 12; trial += 1) {
            const task = randomNetwork(rand, 3 + (trial % 3), 1 + (trial % 6));
            const frames = collect(task);
            checkFrames(frames);
            checkPhysics(task, frames[frames.length - 1]?.meta ?? {});
        }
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
