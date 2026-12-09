/**
 * chaikin-subdivision.test.ts – Direct refinement cross-check, vertex-count
 * and hull properties, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./chaikin-subdivision";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function refine(points: Pt[]): Pt[] {
    const next: Pt[] = [];
    for (let i = 0; i < points.length; i += 1) {
        const a = points[i] as Pt;
        const b = points[(i + 1) % points.length] as Pt;
        next.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]);
        next.push([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]);
    }
    return next;
}

function expected(points: Pt[], rounds: number): Pt[] {
    let current = points;
    for (let i = 0; i < rounds; i += 1) {
        current = refine(current);
    }
    return current;
}

function finalPolygon(input: unknown): Pt[] {
    const frames = collect(input);
    const last = frames[frames.length - 1]!;
    return last.entities
        .filter((entity) => entity.metadata["chain"] === "current")
        .sort((a, b) => Number(a.metadata["index"]) - Number(b.metadata["index"]))
        .map((entity) => entity.value as Pt);
}

describe("ChaikinSubdivision", () => {
    const square: Pt[] = [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
    ];

    it("matches a direct implementation of the corner cut", () => {
        const cases: Array<{ points: Pt[]; rounds: number }> = [
            { points: square, rounds: 1 },
            { points: square, rounds: 3 },
            {
                points: [
                    [0, 0],
                    [6, 2],
                    [8, 7],
                    [2, 8],
                    [-2, 4],
                ],
                rounds: 2,
            },
            { points: [[1, 1], [5, 1], [3, 6]], rounds: 4 },
        ];
        for (const { points, rounds } of cases) {
            const actual = finalPolygon({ points, iterations: rounds });
            const wanted = expected(points, rounds);
            expect(actual.length).toBe(wanted.length);
            for (let i = 0; i < wanted.length; i += 1) {
                expect(actual[i]?.[0]).toBeCloseTo(wanted[i]?.[0] as number, 9);
                expect(actual[i]?.[1]).toBeCloseTo(wanted[i]?.[1] as number, 9);
            }
        }
    });

    it("doubles the vertex count per round and stays in the bounding box", () => {
        const rounds = 3;
        const polygon = finalPolygon({ points: square, iterations: rounds });
        expect(polygon.length).toBe(square.length * 2 ** rounds);

        const xs = square.map((p) => p[0]);
        const ys = square.map((p) => p[1]);
        for (const [x, y] of polygon) {
            expect(x).toBeGreaterThanOrEqual(Math.min(...xs) - 1e-9);
            expect(x).toBeLessThanOrEqual(Math.max(...xs) + 1e-9);
            expect(y).toBeGreaterThanOrEqual(Math.min(...ys) - 1e-9);
            expect(y).toBeLessThanOrEqual(Math.max(...ys) + 1e-9);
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
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
