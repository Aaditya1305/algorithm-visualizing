/**
 * semisort.test.ts – Property tests for Semisort.
 *
 * Checks frame shape, full pseudocode coverage, determinism, termination, and
 * the semisorted property: the output is a permutation whose equal keys are
 * contiguous, with groups in first-seen order.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import semisort from "./semisort";

function drain(input: unknown): VisualFrame[] {
    return [...semisort.run(input)];
}

function finalValues(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return last ? last.entities.map((entity) => Number(entity.label)) : [];
}

function distinctInFirstSeenOrder(values: number[]): number[] {
    const seen = new Set<number>();
    const order: number[] = [];
    for (const value of values) {
        if (!seen.has(value)) {
            seen.add(value);
            order.push(value);
        }
    }
    return order;
}

function isGrouped(values: number[]): boolean {
    const closed = new Set<number>();
    let previous: number | undefined;
    for (const value of values) {
        if (value !== previous) {
            if (closed.has(value)) {
                return false;
            }
            if (previous !== undefined) {
                closed.add(previous);
            }
            previous = value;
        }
    }
    return true;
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
    const lines = semisort.pseudocode?.length ?? 0;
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

describe("Semisort", () => {
    it("emits well-formed frames that terminate and cover every pseudocode line", () => {
        const frames = drain(semisort.defaultInput);
        checkFrameShape(frames);
        expect(frames.length).toBeLessThan(5000);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = semisort.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("groups the default input in first-seen order", () => {
        const input = semisort.defaultInput as number[];
        const output = finalValues(drain(input));
        expect([...output].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
        expect(isGrouped(output)).toBe(true);
        expect(distinctInFirstSeenOrder(output)).toEqual(distinctInFirstSeenOrder(input));
    });

    it("preserves the multiset and groups equal keys on random inputs", () => {
        const random = mulberry32(0x5e3150);
        for (let trial = 0; trial < 60; trial += 1) {
            const length = Math.floor(random() * 20);
            const input = Array.from({ length }, () => Math.floor(random() * 8));
            const frames = drain(input);
            checkFrameShape(frames);
            const output = finalValues(frames);
            expect([...output].sort((a, b) => a - b)).toEqual([...input].sort((a, b) => a - b));
            expect(isGrouped(output)).toBe(true);
            expect(distinctInFirstSeenOrder(output)).toEqual(distinctInFirstSeenOrder(input));
        }
    });

    it("handles empty and single-key inputs", () => {
        expect(finalValues(drain([]))).toEqual([]);
        expect(finalValues(drain([7]))).toEqual([7]);
        expect(finalValues(drain([7, 7, 7]))).toEqual([7, 7, 7]);
    });

    it("is deterministic: two runs produce identical frames", () => {
        const first = drain(semisort.defaultInput);
        const second = drain(semisort.defaultInput);
        expect(second).toEqual(first);
    });
});
