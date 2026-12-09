/**
 * maximum-area-inscribed-triangle.test.ts – Cubic brute-force cross-check on
 * convex point sets, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-area-inscribed-triangle";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function triangleArea(a: Pt, b: Pt, c: Pt): number {
    return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
}

/** Check every triple directly. */
function brute(points: Pt[]): number {
    let best = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            for (let k = j + 1; k < points.length; k += 1) {
                best = Math.max(
                    best,
                    triangleArea(points[i] as Pt, points[j] as Pt, points[k] as Pt),
                );
            }
        }
    }
    return best;
}

function finalArea(points: Pt[]): number {
    const frames = collect({ points });
    return Number(frames[frames.length - 1]?.meta["area"]);
}

/** Points on a circle, already convex and in angular order. */
function convexPoints(count: number, seed: number): Pt[] {
    let state = seed;
    const next = (): number => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state / 2147483648;
    };
    const angles = Array.from({ length: count }, () => next() * 2 * Math.PI).sort((a, b) => a - b);
    return angles.map((angle) => [4 + 3 * Math.cos(angle), 4 + 3 * Math.sin(angle)] as Pt);
}

describe("MaximumAreaInscribedTriangle", () => {
    it("matches the cubic brute force on convex point sets", () => {
        const cases: Pt[][] = [
            [
                [0, 0],
                [6, 0],
                [8, 3],
                [6, 6],
                [0, 6],
                [-2, 3],
            ],
            convexPoints(5, 1),
            convexPoints(7, 2),
            convexPoints(9, 3),
            convexPoints(11, 4),
        ];
        for (const points of cases) {
            expect(finalArea(points)).toBeCloseTo(brute(points), 5);
        }

        // Fuzz the two-pointer scan against the cubic check.
        for (let seed = 10; seed < 30; seed += 1) {
            const points = convexPoints(4 + (seed % 8), seed);
            expect(finalArea(points)).toBeCloseTo(brute(points), 5);
        }
    });

    it("handles degenerate inputs without throwing", () => {
        for (const points of [[], [[1, 1]], [[0, 0], [2, 2]]] as Pt[][]) {
            const frames = collect({ points });
            expect(frames.length).toBeGreaterThan(0);
            expect(frames[frames.length - 1]?.meta["area"]).toBe(0);
        }
    });

    it("emits well-formed point frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["area"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
