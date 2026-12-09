/** minimum-enclosing-ellipse.test.ts - Containment, optimality sanity, frames. */

import { describe, expect, it } from "vitest";
import mod from "./minimum-enclosing-ellipse";

type Pt = [number, number];

function finalMeta(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Evaluate (x-c)^T A (x-c) for the reported center/shape. */
function insideValue(p: Pt, c: number[], A: number[][]): number {
    const dx = p[0] - (c[0] as number);
    const dy = p[1] - (c[1] as number);
    return (
        dx * (A[0]![0]! * dx + A[0]![1]! * dy) + dy * (A[1]![0]! * dx + A[1]![1]! * dy)
    );
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

describe("MinimumEnclosingEllipse", () => {
    it("contains every point and never beats the enclosing circle in area", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 12; trial += 1) {
            const n = 3 + Math.floor(rand() * 5);
            const points: Pt[] = Array.from({ length: n }, () => [
                Math.floor(rand() * 9) - 4,
                Math.floor(rand() * 9) - 4,
            ]);
            const meta = finalMeta({ points });
            expect(meta.meta.converged).toBe(true);

            const shape = meta.meta.shape as number[];
            const A = [
                [shape[0]!, shape[1]!],
                [shape[1]!, shape[2]!],
            ];
            for (const p of points) {
                expect(insideValue(p, meta.meta.center as number[], A)).toBeLessThanOrEqual(
                    1 + 1e-2,
                );
            }

            // Minimum enclosing circle radius is at most the farthest point distance.
            const c = meta.meta.center as number[];
            const radius = Math.max(...points.map((p) => Math.hypot(p[0] - c[0]!, p[1] - c[1]!)));
            expect(meta.meta.area as number).toBeLessThanOrEqual(Math.PI * radius * radius + 1e-6);
        }
    });

    it("matches the Steiner circumellipse area for a triangle", () => {
        // Triangle (0,0), (4,0), (0,3) has area 6; the optimal circumellipse
        // area is 4*pi*area/(3*sqrt(3)).
        const meta = finalMeta({
            points: [
                [0, 0],
                [4, 0],
                [0, 3],
            ],
        });
        const expected = (4 * Math.PI * 6) / (3 * Math.sqrt(3));
        expect(meta.meta.area as number).toBeCloseTo(expected, 1);
    });

    it("emits well-formed frames and is deterministic", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(2);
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

    it("handles degenerate and empty inputs", () => {
        const collinear = finalMeta({
            points: [
                [0, 0],
                [2, 2],
                [4, 4],
            ],
        });
        expect(collinear.meta.converged).toBe(true);
        expect(collinear.meta.area as number).toBeGreaterThanOrEqual(0);

        const empty = finalMeta({ points: [] });
        expect(empty.meta.area).toBe(0);
    });
});
