/**
 * hausdorff-distance.test.ts – Direct double-loop cross-check, symmetry and
 * identity properties, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hausdorff-distance";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function directed(p: Pt[], q: Pt[]): number {
    let worst = 0;
    for (const a of p) {
        let nearest = Number.POSITIVE_INFINITY;
        for (const b of q) {
            nearest = Math.min(nearest, Math.hypot(a[0] - b[0], a[1] - b[1]));
        }
        worst = Math.max(worst, nearest);
    }
    return worst;
}

function brute(a: Pt[], b: Pt[]): number {
    return Math.max(directed(a, b), directed(b, a));
}

function answer(a: Pt[], b: Pt[]): number {
    const frames = collect({ a, b });
    return Number(frames[frames.length - 1]?.meta["symmetric"]);
}

describe("HausdorffDistance", () => {
    it("matches the direct double-loop definition", () => {
        const cases: Array<[Pt[], Pt[]]> = [
            [
                [
                    [0, 0],
                    [4, 1],
                    [2, 5],
                    [7, 3],
                ],
                [
                    [1, 1],
                    [5, 2],
                    [3, 6],
                    [8, 4],
                ],
            ],
            [
                [
                    [0, 0],
                    [10, 0],
                ],
                [
                    [5, 0],
                ],
            ],
            [
                [
                    [-2, -2],
                    [3, 4],
                ],
                [
                    [3, 4],
                    [-2, -2],
                ],
            ],
            [
                [
                    [0, 0],
                    [1, 0],
                    [0, 1],
                ],
                [
                    [1, 1],
                    [2, 2],
                ],
            ],
        ];
        for (const [a, b] of cases) {
            expect(answer(a, b)).toBeCloseTo(brute(a, b), 9);
        }
    });

    it("is zero for identical sets and symmetric under swapping", () => {
        const a: Pt[] = [
            [0, 0],
            [2, 3],
            [5, 1],
        ];
        const b: Pt[] = [
            [1, 2],
            [4, 4],
            [6, 0],
        ];
        expect(answer(a, a)).toBe(0);
        expect(answer(a, b)).toBeCloseTo(answer(b, a), 9);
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
        expect(frames[frames.length - 1]?.meta["symmetric"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
