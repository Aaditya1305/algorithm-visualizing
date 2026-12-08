/**
 * lazy-select.test.ts – Correctness, frame-shape, termination and determinism
 * checks for Lazy Select.
 */

import { describe, expect, it } from "vitest";
import lazySelect, { lazySelectTrace, lazySelectValue } from "./lazy-select";

function framesFor(input: unknown) {
    return [...lazySelect.run(input)];
}

function lcg(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state;
    };
}

function checkFrameShape(frames: ReturnType<typeof framesFor>) {
    const lines = lazySelect.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.layout).toBe(lazySelect.visualType);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) expect(typeof entity.value).toBe("number");
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Lazy Select", () => {
    it("returns the exact k-th smallest for random arrays and every rank", () => {
        const rand = lcg(424242);
        for (let trial = 0; trial < 40; trial += 1) {
            const length = 1 + (rand() % 40);
            const input = Array.from({ length }, () => (rand() % 200) - 100);
            const sorted = [...input].sort((a, b) => a - b);
            for (let k = 1; k <= length; k += 1) {
                expect(lazySelectValue(input, k, trial * 7919 + k)).toBe(sorted[k - 1]);
            }
            const traceK = 1 + (rand() % length);
            const trace = lazySelectTrace(input, traceK, trial);
            expect(trace.answer).toBe(sorted[traceK - 1]);
            expect(trace.events.length).toBeGreaterThan(0);
        }
    });

    it("agrees with a brute-force reference on the default query", () => {
        const input = lazySelect.defaultInput as { array: number[]; k: number };
        const sorted = [...input.array].sort((a, b) => a - b);
        expect(lazySelectValue(input.array, input.k)).toBe(sorted[input.k - 1]);
    });

    it("emits well-formed frames that terminate and cover the pseudocode", () => {
        const frames = framesFor(lazySelect.defaultInput);
        expect(frames.length).toBeGreaterThan(3);
        checkFrameShape(frames);
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        const lines = lazySelect.pseudocode?.length ?? 0;
        for (let line = 0; line < lines; line += 1) expect(used.has(line)).toBe(true);
    });

    it("is deterministic: running twice returns identical frames", () => {
        const first = framesFor(lazySelect.defaultInput);
        const second = framesFor(lazySelect.defaultInput);
        expect(second).toEqual(first);
        expect(lazySelectValue([5, 1, 9, 3, 7], 4)).toBe(lazySelectValue([5, 1, 9, 3, 7], 4));
    });
});
