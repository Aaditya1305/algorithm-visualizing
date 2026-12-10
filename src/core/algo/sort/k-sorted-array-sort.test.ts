/**
 * k-sorted-array-sort.test.ts – Property tests for K-Sorted Array Sort.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, the
 * k-sorted fast path, and correctness on arbitrary inputs through the fallback.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import kSortedArraySort from "./k-sorted-array-sort";

function drain(input: unknown): VisualFrame[] {
    return [...kSortedArraySort.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function fallbackUsed(frames: VisualFrame[]): boolean {
    const last = frames[frames.length - 1];
    return last?.meta.fallback === true;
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
    const lines = kSortedArraySort.pseudocode?.length ?? 0;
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

describe("K-Sorted Array Sort", () => {
    it("emits well-formed frames that terminate and cover every pseudocode line", () => {
        const frames = drain(kSortedArraySort.defaultInput);
        checkFrameShape(frames);
        expect(frames.length).toBeLessThan(5000);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = kSortedArraySort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("sorts the default k-sorted input without falling back", () => {
        const input = kSortedArraySort.defaultInput as number[];
        const frames = drain(input);
        expect(finalValues(frames)).toEqual([...input].sort((a, b) => a - b));
        expect(fallbackUsed(frames)).toBe(false);
    });

    it("takes the fast path on a constructed k-sorted array", () => {
        const values = [2, 1, 4, 3, 6, 5, 8, 7];
        const frames = drain({ values, k: 2 });
        expect(finalValues(frames)).toEqual([...values].sort((a, b) => a - b));
        expect(fallbackUsed(frames)).toBe(false);
    });

    it("still sorts arbitrary inputs through the fallback", () => {
        const random = mulberry32(0x4b5a12);
        for (let trial = 0; trial < 50; trial += 1) {
            const length = Math.floor(random() * 16);
            const values = Array.from({ length }, () => Math.floor(random() * 21) - 10);
            const k = Math.floor(random() * 4);
            const frames = drain({ values, k });
            checkFrameShape(frames);
            expect(finalValues(frames)).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("handles empty, singleton, sorted, and zero-window inputs", () => {
        expect(finalValues(drain([]))).toEqual([]);
        expect(finalValues(drain([42]))).toEqual([42]);
        expect(finalValues(drain({ values: [1, 2, 3, 4, 5], k: 0 }))).toEqual([1, 2, 3, 4, 5]);
        expect(fallbackUsed(drain({ values: [1, 2, 3, 4, 5], k: 0 }))).toBe(false);
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = drain(kSortedArraySort.defaultInput);
        const second = drain(kSortedArraySort.defaultInput);
        expect(second).toEqual(first);
    });
});
