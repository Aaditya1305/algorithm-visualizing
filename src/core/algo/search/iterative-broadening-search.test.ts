/**
 * iterative-broadening-search.test.ts – Property tests for Iterative Broadening.
 */

import { describe, expect, it } from "vitest";
import mod from "./iterative-broadening-search";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

describe("Iterative Broadening Search", () => {
    it("finds exactly the targets present in the tree", () => {
        const rng = mulberry32(13);
        for (let trial = 0; trial < 25; trial += 1) {
            const depth = 2 + Math.floor(rng() * 3);
            const leafCount = 2 ** depth;
            const target = 1 + Math.floor(rng() * (leafCount + 2));
            const frames = [...mod.run({ target, depth })];
            const last = frames[frames.length - 1];
            const expected = target >= 1 && target <= leafCount;
            expect(Boolean(last?.meta.found)).toBe(expected);
            if (expected) {
                const match = frames.find((frame) => frame.codeLineNumber === 6);
                expect(Number(match?.meta.leaf)).toBe(target);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(2000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
