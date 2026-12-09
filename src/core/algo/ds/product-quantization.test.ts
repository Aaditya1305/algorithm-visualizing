/**
 * product-quantization.test.ts - Independent exhaustive-reference encoder,
 * frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./product-quantization";
import type { VisualFrame } from "@/types";

function sq(a: number[], b: number[]): number {
    let total = 0;
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const d = (a[i] ?? 0) - (b[i] ?? 0);
        total += d * d;
    }
    return total;
}

function split(v: number[], books: number[][][], skipped: number): number[] {
    let offset = 0;
    for (let s = 0; s < skipped; s += 1) offset += books[s]?.[0]?.length ?? 0;
    return v.slice(offset, offset + (books[skipped]?.[0]?.length ?? 0));
}

function encode(v: number[], books: number[][][]): number[] {
    return books.map((book, s) => {
        const sub = split(v, books, s);
        let best = 0;
        let bestDist = Infinity;
        book.forEach((centroid, index) => {
            const d = sq(sub, centroid);
            if (d < bestDist) {
                bestDist = d;
                best = index;
            }
        });
        return best;
    });
}

function reconstruct(code: number[], books: number[][][]): number[] {
    return code.flatMap((c, s) => books[s]?.[c] ?? []);
}

function asymmetric(query: number[], code: number[], books: number[][][]): number {
    return code.reduce((sum, c, s) => sum + sq(split(query, books, s), books[s]?.[c] ?? []), 0);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Product Quantization", () => {
    it("matches an exhaustive reference on the default input", () => {
        const input = mod.defaultInput as {
            vectors: number[][];
            codebooks: number[][][];
            query: number[];
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        const codes = input.vectors.map((v) => encode(v, input.codebooks));
        const distances = codes.map((c) => asymmetric(input.query, c, input.codebooks));
        const expected: Timeline = {
            codes,
            reconstructed: codes.map((c) => reconstruct(c, input.codebooks)),
            errors: input.vectors.map((v, i) => sq(v, reconstruct(codes[i] ?? [], input.codebooks))),
            distances,
        };
        expect(last?.["codes"]).toEqual(expected.codes);
        expect(last?.["reconstructed"]).toEqual(expected.reconstructed);
        expect(last?.["errors"]).toEqual(expected.errors);
        expect(last?.["distances"]).toEqual(expected.distances);
        expect(last?.["nearest"]).toBe(distances.indexOf(Math.min(...distances)));
    });

    it("matches the reference across other codebooks and dimensions", () => {
        const cases: Array<{ vectors: number[][]; codebooks: number[][][]; query: number[] }> = [
            { vectors: [[0, 0, 0]], codebooks: [[[0, 0]], [[0]]], query: [0, 0, 0] },
            {
                vectors: [[1, 1, 2, 2], [3, 3, 4, 4], [-1, -1, 0, 0]],
                codebooks: [
                    [[1, 1], [3, 3], [-1, -1]],
                    [[2, 2], [4, 4], [0, 0]],
                ],
                query: [2, 2, 3, 3],
            },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            const codes = c.vectors.map((v) => encode(v, c.codebooks));
            expect(last?.["codes"]).toEqual(codes);
            expect(last?.["distances"]).toEqual(
                codes.map((code) => asymmetric(c.query, code, c.codebooks)),
            );
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});

interface Timeline {
    codes: number[][];
    reconstructed: number[][];
    errors: number[];
    distances: number[];
}
