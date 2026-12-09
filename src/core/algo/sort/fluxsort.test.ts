/**
 * fluxsort.test.ts – Property tests for Fluxsort.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, and
 * that the final frame matches the reference sort.
 */

import { describe, expect, it } from "vitest";
import fluxsort from "./fluxsort";

function drain(input: unknown) {
    return [...fluxsort.run(input)];
}

function finalValues(frames: ReturnType<typeof drain>): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

describe("Fluxsort", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(fluxsort.defaultInput);
        const pseudo = fluxsort.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("array");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        const first = drain(fluxsort.defaultInput);
        const second = drain(fluxsort.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("sorts random arrays like the reference", () => {
        const random = mulberry32(0xf1a5);
        const cases: number[][] = [[], [1], [2, 1], [4, 4, 4]];
        for (let t = 0; t < 40; t += 1) {
            const length = 1 + Math.floor(random() * 16);
            cases.push(Array.from({ length }, () => Math.floor(random() * 25)));
        }

        for (const input of cases) {
            const expected = [...input].sort((a, b) => a - b);
            expect(finalValues(drain(input))).toEqual(expected);
        }
    });
});
