/** frechet-distance-discrete.test.ts - Exhaustive coupling check, symmetry, frames. */

import { describe, expect, it } from "vitest";
import mod from "./frechet-distance-discrete";

type Pt = [number, number];

function d(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Exhaustively enumerate every monotone coupling (no memoization, tiny inputs). */
function brute(p: Pt[], q: Pt[], i = 0, j = 0): number {
    if (i === p.length - 1 && j === q.length - 1) {
        return d(p[i] as Pt, q[j] as Pt);
    }
    const here = d(p[i] as Pt, q[j] as Pt);
    const options: number[] = [];
    if (i + 1 < p.length) options.push(brute(p, q, i + 1, j));
    if (j + 1 < q.length) options.push(brute(p, q, i, j + 1));
    if (i + 1 < p.length && j + 1 < q.length) options.push(brute(p, q, i + 1, j + 1));
    return Math.max(here, Math.min(...options));
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function finalMeta(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

describe("FrechetDistanceDiscrete", () => {
    it("matches exhaustive coupling enumeration on tiny polylines", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 20; trial += 1) {
            const m = 1 + Math.floor(rand() * 3);
            const n = 1 + Math.floor(rand() * 3);
            const p: Pt[] = Array.from({ length: m }, () => [
                Math.floor(rand() * 5),
                Math.floor(rand() * 5),
            ]);
            const q: Pt[] = Array.from({ length: n }, () => [
                Math.floor(rand() * 5),
                Math.floor(rand() * 5),
            ]);
            const expected = brute(p, q);
            const actual = finalMeta({ p, q }).meta.distance as number;
            expect(actual).toBeCloseTo(expected, 10);
        }
    });

    it("is symmetric and zero on identical polylines", () => {
        const p: Pt[] = [
            [0, 0],
            [2, 1],
            [4, 0],
        ];
        const q: Pt[] = [
            [0, 1],
            [1, 2],
            [3, 1],
            [5, 2],
        ];
        const pq = finalMeta({ p, q }).meta.distance as number;
        const qp = finalMeta({ q, p }).meta.distance as number;
        expect(pq).toBeCloseTo(qp, 10);
        expect(finalMeta({ p, q: p }).meta.distance).toBe(0);
    });

    it("emits well-formed grid frames and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.meta.rows).toBe(4);
            expect(frame.meta.cols).toBe(5);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(entity.metadata.row).toBeGreaterThanOrEqual(0);
                expect(entity.metadata.col).toBeGreaterThanOrEqual(0);
            }
        });
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("treats an empty polyline as distance zero", () => {
        const frames = [...mod.run({ p: [], q: [[0, 0]] })];
        expect(frames.length).toBe(1);
        expect(frames[0]!.meta.distance).toBe(0);
    });
});
