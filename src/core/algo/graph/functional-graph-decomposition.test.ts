/**
 * functional-graph-decomposition.test.ts - Brute-force cycle and tail check,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./functional-graph-decomposition";
import type { VisualFrame } from "@/types";

type NextMap = Record<string, string>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.meta).toBeDefined();
    });
}

function verticesOf(next: NextMap): string[] {
    return [...new Set([...Object.keys(next), ...Object.values(next)])].sort();
}

function brute(next: NextMap): { cycles: string[]; components: number; maxTail: number } {
    const vertices = verticesOf(next);
    const succ = (v: string): string => next[v] ?? v;
    const assigned = new Set<string>();
    const cycleNodes = new Set<string>();
    const cycles: string[][] = [];
    for (const start of vertices) {
        if (assigned.has(start)) continue;
        const order: string[] = [];
        const index = new Map<string, number>();
        let cur = start;
        while (!index.has(cur)) {
            index.set(cur, order.length);
            order.push(cur);
            cur = succ(cur);
        }
        const cycle = order.slice(index.get(cur) as number);
        for (const v of order) assigned.add(v);
        // A walk from a tree vertex can re-enter an already recorded cycle.
        if (!cycle.some((v) => cycleNodes.has(v))) cycles.push(cycle);
        for (const v of cycle) cycleNodes.add(v);
    }
    let maxTail = 0;
    for (const start of vertices) {
        let cur = start;
        let depth = 0;
        while (!cycleNodes.has(cur) && depth <= vertices.length) {
            cur = succ(cur);
            depth += 1;
        }
        maxTail = Math.max(maxTail, depth);
    }
    const seen = new Set<string>();
    let components = 0;
    for (const start of vertices) {
        if (seen.has(start)) continue;
        components += 1;
        const stack = [start];
        seen.add(start);
        while (stack.length > 0) {
            const u = stack.pop() as string;
            const neighbors = [succ(u), ...vertices.filter((v) => succ(v) === u)];
            for (const w of neighbors) {
                if (!seen.has(w)) {
                    seen.add(w);
                    stack.push(w);
                }
            }
        }
    }
    return {
        cycles: cycles.map((c) => [...c].sort().join(",")).sort(),
        components,
        maxTail,
    };
}

describe("Functional Graph Decomposition", () => {
    it("matches a brute-force cycle and tail analysis on small graphs", () => {
        const inputs: NextMap[] = [
            (mod.defaultInput as { next: NextMap }).next,
            { A: "A", B: "B", C: "C" },
            { A: "B", B: "A" },
            { A: "B", B: "C", C: "D", D: "B", E: "A" },
        ];
        for (const next of inputs) {
            const frames = [...mod.run({ next })];
            checkFrames(frames);
            const expected = brute(next);
            const meta = frames[frames.length - 1]?.meta;
            expect(Number(meta?.["cycles"])).toBe(expected.cycles.length);
            expect(String(meta?.["cycleNodes"]).split(",").sort()).toEqual(
                [...new Set(expected.cycles.join(",").split(",").filter(Boolean))].sort(),
            );
            expect(Number(meta?.["components"])).toBe(expected.components);
            expect(Number(meta?.["maxTailDepth"])).toBe(expected.maxTail);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("handles an empty graph", () => {
        const frames = [...mod.run({ next: {} })];
        expect(frames.length).toBe(1);
        expect(frames[0]?.entities).toEqual([]);
    });
});
