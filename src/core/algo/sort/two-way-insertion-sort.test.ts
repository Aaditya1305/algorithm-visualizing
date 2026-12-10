/**
 * two-way-insertion-sort.test.ts – Property tests for Two-Way Insertion Sort.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, and
 * that the final frame matches an independent reference sort.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import twoWayInsertionSort from "./two-way-insertion-sort";

function drain(input: unknown): VisualFrame[] {
    return [...twoWayInsertionSort.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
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
    const lines = twoWayInsertionSort.pseudocode?.length ?? 0;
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

describe("Two-Way Insertion Sort", () => {
    it("emits well-formed frames that terminate and cover every pseudocode line", () => {
        const frames = drain(twoWayInsertionSort.defaultInput);
        checkFrameShape(frames);
        expect(frames.length).toBeLessThan(5000);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = twoWayInsertionSort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("sorts the default input like the reference sort", () => {
        const input = twoWayInsertionSort.defaultInput as number[];
        expect(finalValues(drain(input))).toEqual([...input].sort((a, b) => a - b));
    });

    it("sorts random arrays with duplicates like the reference sort", () => {
        const random = mulberry32(0x2f0b1e);
        const cases: number[][] = [[], [1], [2, 1], [4, 4, 4], [5, 4, 3, 2, 1]];
        for (let trial = 0; trial < 60; trial += 1) {
            const length = Math.floor(random() * 20);
            cases.push(Array.from({ length }, () => Math.floor(random() * 21) - 10));
        }
        for (const input of cases) {
            const frames = drain(input);
            checkFrameShape(frames);
            expect(finalValues(frames)).toEqual([...input].sort((a, b) => a - b));
        }
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = drain(twoWayInsertionSort.defaultInput);
        const second = drain(twoWayInsertionSort.defaultInput);
        expect(second).toEqual(first);
    });
});
