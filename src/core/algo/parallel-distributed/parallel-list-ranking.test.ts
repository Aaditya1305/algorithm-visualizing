/**
 * parallel-list-ranking.test.ts - Sequential walk cross-check on random lists,
 * logarithmic round bound, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./parallel-list-ranking";
import type { VisualFrame } from "@/types";

interface Input {
    next: number[];
    values: number[];
}

/** Build a random acyclic list by linking a shuffled permutation. */
function randomList(seed: number, n: number): Input {
    let state = seed >>> 0;
    const random = (): number => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
    const order = Array.from({ length: n }, (_, index) => index);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const next = Array.from({ length: n }, () => -1);
    for (let i = 0; i + 1 < n; i += 1) next[order[i]!] = order[i + 1]!;
    return { next, values: Array.from({ length: n }, () => Math.floor(random() * 20) - 10) };
}

/** Independent sequential walk from each node to the end. */
function walk(input: Input): { rank: number[]; suffix: number[] } {
    const rank: number[] = [];
    const suffix: number[] = [];
    for (let start = 0; start < input.next.length; start += 1) {
        let count = 0;
        let sum = 0;
        let node = start;
        const seen = new Set<number>();
        while (node >= 0 && !seen.has(node)) {
            seen.add(node);
            count += 1;
            sum += input.values[node] ?? 0;
            node = input.next[node] ?? -1;
        }
        rank.push(count);
        suffix.push(sum);
    }
    return { rank, suffix };
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    const ids = new Set(Array.from({ length: n }, (_, index) => `node-${index}`));
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.every((edge) => ids.has(edge.sourceId) && ids.has(edge.targetId))).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Parallel list ranking", () => {
    it("matches a sequential walk on random lists", () => {
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 2 + (trial % 9);
            const input = randomList(trial + 7, n);
            const frames = [...mod.run(input)];
            checkFrames(frames, n);
            const final = frames[frames.length - 1]!.meta;
            const expected = walk(input);
            expect(final["rank"]).toEqual(expected.rank);
            expect(final["suffix"]).toEqual(expected.suffix);
            expect(final["settled"]).toBe(true);
        }
    });

    it("settles within the logarithmic round bound", () => {
        const n = 32;
        const input = randomList(99, n);
        const frames = [...mod.run(input)];
        checkFrames(frames, n);
        const final = frames[frames.length - 1]!.meta;
        expect(Number(final["round"])).toBeLessThanOrEqual(Math.ceil(Math.log2(n + 1)) + 2);
    });

    it("is deterministic for the same input", () => {
        const input = mod.defaultInput as Input;
        const first = [...mod.run(input)];
        const second = [...mod.run(input)];
        expect(second.map((frame) => frame.description)).toEqual(first.map((frame) => frame.description));
        expect(second[second.length - 1]!.meta).toEqual(first[first.length - 1]!.meta);
    });

    it("references every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
    });
});
