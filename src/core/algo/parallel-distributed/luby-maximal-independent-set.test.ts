/**
 * luby-maximal-independent-set.test.ts - Independence and maximality oracle
 * over several graphs, frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./luby-maximal-independent-set";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number, m: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(m);
        expect(frame.edges.every((edge) => !edge.directed)).toBe(true);
        expect(frame.edges.every((edge) => edge.state !== "error")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function finalSet(n: number, edges: number[][], seed: number): number[] {
    const frames = [...mod.run({ n, edges, seed })];
    return frames[frames.length - 1]!.meta["mis"] as number[];
}

function assertMaximal(mis: number[], n: number, edges: number[][]): void {
    const member = new Set(mis);
    for (const [u, v] of edges) {
        expect(member.has(u) && member.has(v)).toBe(false);
    }
    for (let v = 0; v < n; v += 1) {
        if (member.has(v)) continue;
        const covered = edges.some(([a, b]) => (a === v && member.has(b)) || (b === v && member.has(a)));
        expect(covered).toBe(true);
    }
}

describe("LubyMaximalIndependentSet", () => {
    it("returns a maximal independent set on structured graphs", () => {
        const graphs: Array<[number, number[][]]> = [
            [5, []],
            [5, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]],
            [5, [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]]],
            [6, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]],
        ];
        for (const [n, edges] of graphs) {
            for (const seed of [1, 7, 42]) {
                const frames = [...mod.run({ n, edges, seed })];
                checkFrames(frames, n, edges.length);
                assertMaximal(finalSet(n, edges, seed), n, edges);
            }
        }
        expect(finalSet(5, [], 3).length).toBe(5);
        expect(finalSet(5, graphs[2]![1], 3).length).toBe(1);
    });

    it("returns a maximal independent set on random graphs", () => {
        let state = 12345;
        const rand = () => {
            state = (state * 1103515245 + 12345) & 0x7fffffff;
            return state / 0x7fffffff;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 2 + Math.floor(rand() * 10);
            const edges: number[][] = [];
            for (let u = 0; u < n; u += 1) {
                for (let v = u + 1; v < n; v += 1) {
                    if (rand() < 0.3) edges.push([u, v]);
                }
            }
            const frames = [...mod.run({ n, edges, seed: trial })];
            checkFrames(frames, n, edges.length);
            assertMaximal(finalSet(n, edges, trial), n, edges);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const input = { n: 10, edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]], seed: 99 };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
