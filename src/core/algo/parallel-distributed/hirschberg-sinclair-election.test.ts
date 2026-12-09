/**
 * hirschberg-sinclair-election.test.ts - Unique-maximum leader across ring
 * sizes and permutations, monotone survivors, message bound, frame shape,
 * determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hirschberg-sinclair-election";
import type { VisualFrame } from "@/types";

function shuffle(values: number[], seed: number): number[] {
    const out = values.slice();
    let state = seed;
    for (let i = out.length - 1; i > 0; i -= 1) {
        state = (state * 1103515245 + 12345) % 2147483648;
        const j = state % (i + 1);
        const tmp = out[i]!;
        out[i] = out[j]!;
        out[j] = tmp;
    }
    return out;
}

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(n < 2 ? 0 : n);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Hirschberg-Sinclair election", () => {
    it("elects the unique maximum for many ring sizes and orders", () => {
        for (let n = 1; n <= 9; n += 1) {
            for (let seed = 1; seed <= 4; seed += 1) {
                const ids = shuffle(Array.from({ length: n }, (_, i) => i + 1), seed * 17 + n);
                const frames = [...mod.run({ ids })];
                checkFrames(frames, n);
                const final = frames[frames.length - 1]!.meta;
                expect(final["leader"]).toBe(Math.max(...ids));
                expect(final["survivors"]).toBe(n === 0 ? 0 : 1);
            }
        }
    });

    it("never increases the number of survivors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const survivors = frames.map((frame) => Number(frame.meta["survivors"]));
        for (let i = 1; i < survivors.length; i += 1) {
            expect(survivors[i]!).toBeLessThanOrEqual(survivors[i - 1]!);
        }
        expect(survivors[0]).toBe(7);
        expect(survivors[survivors.length - 1]).toBe(1);
    });

    it("keeps the message count within the O(n log n) bound", () => {
        for (let n = 2; n <= 9; n += 1) {
            const ids = shuffle(Array.from({ length: n }, (_, i) => i + 1), n * 13);
            const frames = [...mod.run({ ids })];
            const total = Number(frames[frames.length - 1]!.meta["totalProbes"]);
            expect(total).toBeLessThanOrEqual(4 * n * (Math.ceil(Math.log2(n)) + 1));
            expect(total).toBeGreaterThan(0);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
