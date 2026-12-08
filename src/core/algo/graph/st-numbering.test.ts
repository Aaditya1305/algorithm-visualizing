/**
 * st-numbering.test.ts – The st-property, permutation shape, determinism and
 * termination on small 2-connected graphs.
 */

import { describe, expect, it } from "vitest";
import mod from "./st-numbering";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function symmetrize(adjacency: Adj): Map<string, Set<string>> {
    const result = new Map<string, Set<string>>();
    for (const [a, list] of Object.entries(adjacency)) {
        if (!result.has(a)) result.set(a, new Set());
        for (const b of list) {
            if (!result.has(b)) result.set(b, new Set());
            result.get(a)?.add(b);
            result.get(b)?.add(a);
        }
    }
    return result;
}

function cycle(n: number): Adj {
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const adjacency: Adj = {};
    labels.forEach((label, i) => {
        adjacency[label] = [labels[(i + 1) % n] as string, labels[(i + n - 1) % n] as string];
    });
    return adjacency;
}

function verify(adjacency: Adj, s?: string, t?: string): void {
    const frames = [...mod.run({ adjacency, s, t })];
    checkFrames(frames);
    const meta = frames[frames.length - 1]?.meta;
    expect(meta?.["complete"]).toBe(true);
    const order = meta?.["order"] as string[];
    const adj = symmetrize(adjacency);
    expect(order.length).toBe(adj.size);
    expect(new Set(order).size).toBe(adj.size);
    expect(order[0]).toBe(meta?.["s"]);
    expect(order[order.length - 1]).toBe(meta?.["t"]);
    order.forEach((v, index) => {
        if (index === 0 || index === order.length - 1) return;
        const neighbors = adj.get(v) ?? new Set();
        const earlier = order.slice(0, index).some((u) => neighbors.has(u));
        const later = order.slice(index + 1).some((u) => neighbors.has(u));
        expect(earlier).toBe(true);
        expect(later).toBe(true);
    });
}

describe("st-Numbering", () => {
    it("numbers 2-connected graphs with the st-property", () => {
        verify(cycle(5), "A", "C");
        verify(cycle(6));
        verify({
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        });
        verify({
            A: ["B", "D", "E"],
            B: ["A", "C", "E"],
            C: ["B", "D", "E"],
            D: ["A", "C", "E"],
            E: ["A", "B", "C", "D"],
        });
        verify({
            A: ["B", "E"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "A", "C"],
        });
        verify(
            {
                A: ["C", "D"],
                B: ["C", "D"],
                C: ["A", "B"],
                D: ["A", "B"],
            },
            "A",
            "B",
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
