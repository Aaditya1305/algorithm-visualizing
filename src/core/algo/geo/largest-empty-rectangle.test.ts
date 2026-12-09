/** largest-empty-rectangle.test.ts - Brute-force over candidate rectangles, frames. */

import { describe, expect, it } from "vitest";
import mod from "./largest-empty-rectangle";

type Pt = [number, number];
type Box = [number, number, number, number];

function uniqueSorted(values: number[]): number[] {
    return [...new Set(values)].sort((a, b) => a - b);
}

/** Exhaustive reference: every rectangle with sides on candidate coordinates. */
function brute(points: Pt[], box: Box): number {
    const xs = uniqueSorted([box[0], box[2], ...points.map((p) => p[0])]);
    const ys = uniqueSorted([box[1], box[3], ...points.map((p) => p[1])]);
    let best = 0;
    for (let a = 0; a < xs.length; a += 1) {
        for (let b = a + 1; b < xs.length; b += 1) {
            for (let c = 0; c < ys.length; c += 1) {
                for (let d = c + 1; d < ys.length; d += 1) {
                    const [x0, x1, y0, y1] = [xs[a]!, xs[b]!, ys[c]!, ys[d]!];
                    const blocked = points.some(
                        (p) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1,
                    );
                    if (!blocked) {
                        best = Math.max(best, (x1 - x0) * (y1 - y0));
                    }
                }
            }
        }
    }
    return best;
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

describe("LargestEmptyRectangle", () => {
    it("matches the exhaustive candidate-rectangle reference", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 12; trial += 1) {
            const n = Math.floor(rand() * 7);
            const points: Pt[] = Array.from({ length: n }, () => [
                Math.floor(rand() * 9),
                Math.floor(rand() * 9),
            ]);
            const box: Box = [0, 0, 10, 10];
            expect(finalMeta({ points, box }).meta.area).toBe(brute(points, box));
        }
    });

    it("returns the whole box when there are no obstacles", () => {
        const meta = finalMeta({ points: [], box: [0, 0, 4, 3] });
        expect(meta.meta.area).toBe(12);
        expect(meta.meta.rectangle).toEqual([0, 0, 4, 3]);
    });

    it("emits well-formed frames and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(3);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
