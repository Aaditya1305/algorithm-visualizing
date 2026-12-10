/**
 * x-plus-y-sort.test.ts – Property tests for X + Y Sorting.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, and
 * that the emitted sums match a brute-force Cartesian product sort.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import xPlusYSort from "./x-plus-y-sort";

function drain(input: unknown): VisualFrame[] {
    return [...xPlusYSort.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function bruteForce(x: number[], y: number[]): number[] {
    const sums: number[] = [];
    for (const a of x) {
        for (const b of y) {
            sums.push(a + b);
        }
    }
    return sums.sort((a, b) => a - b);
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

function checkFrameShape(frames: VisualFrame[]): void {
    const lines = xPlusYSort.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.layout).toBe("array");
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            expect(typeof entity.value).toBe("number");
        }
    });
}

describe("X + Y Sorting", () => {
    it("emits well-formed frames that terminate and cover every pseudocode line", () => {
        const frames = drain(xPlusYSort.defaultInput);
        checkFrameShape(frames);
        expect(frames.length).toBeLessThan(5000);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = xPlusYSort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("sorts the default pairwise sums by brute force", () => {
        const input = xPlusYSort.defaultInput as { x: number[]; y: number[] };
        expect(finalValues(drain(input))).toEqual(bruteForce(input.x, input.y));
    });

    it("matches the brute-force Cartesian product on random inputs", () => {
        const random = mulberry32(0x5150aa);
        for (let trial = 0; trial < 50; trial += 1) {
            const x = Array.from(
                { length: Math.floor(random() * 5) },
                () => Math.floor(random() * 21) - 10,
            );
            const y = Array.from(
                { length: Math.floor(random() * 5) },
                () => Math.floor(random() * 21) - 10,
            );
            const frames = drain({ x, y });
            checkFrameShape(frames);
            expect(finalValues(frames)).toEqual(bruteForce(x, y));
        }
    });

    it("handles an empty collection without emitting sums", () => {
        expect(finalValues(drain({ x: [], y: [1, 2, 3] }))).toEqual([]);
        expect(finalValues(drain({ x: [1, 2], y: [] }))).toEqual([]);
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = drain(xPlusYSort.defaultInput);
        const second = drain(xPlusYSort.defaultInput);
        expect(second).toEqual(first);
    });
});
