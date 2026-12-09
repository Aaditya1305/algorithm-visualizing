/**
 * robust-orientation-predicate.test.ts - Exact big-integer oracle, sign
 * antisymmetry, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./robust-orientation-predicate";

type Pt = [number, number];

const input = mod.defaultInput as { points: Pt[]; queries: Array<[number, number, number]> };

function collect(value: unknown) {
    return [...mod.run(value)];
}

/** Independent exact orientation on integer points using BigInt. */
function exactSign(a: Pt, b: Pt, c: Pt): number {
    const left = BigInt(b[0] - a[0]) * BigInt(c[1] - a[1]);
    const right = BigInt(b[1] - a[1]) * BigInt(c[0] - a[0]);
    const det = left - right;
    return det > 0n ? 1 : det < 0n ? -1 : 0;
}

/** Last reported sign per query index. */
function signsByQuery(frames: ReturnType<typeof collect>): Map<number, number> {
    const signs = new Map<number, number>();
    for (const frame of frames) {
        const index = frame.meta["queryIndex"];
        const sign = frame.meta["sign"];
        if (index !== undefined && sign !== undefined) {
            signs.set(Number(index), Number(sign));
        }
    }
    return signs;
}

describe("RobustOrientationPredicate", () => {
    it("agrees with the exact BigInt oracle on every query", () => {
        const frames = collect(input);
        const signs = signsByQuery(frames);
        expect(signs.size).toBe(input.queries.length);
        input.queries.forEach((query, index) => {
            const expected = exactSign(
                input.points[query[0]]!,
                input.points[query[1]]!,
                input.points[query[2]]!,
            );
            expect(signs.get(index)).toBe(expected);
        });
        // The collinear query must have exercised the exact fallback.
        expect(frames.some((frame) => frame.meta["exact"] === true)).toBe(true);
        expect(frames.some((frame) => frame.meta["reliable"] === true)).toBe(true);
    });

    it("flips the sign when two arguments are swapped", () => {
        const points: Pt[] = [
            [0, 0],
            [3, 1],
            [1, 4],
        ];
        const forward = signsByQuery(collect({ points, queries: [[0, 1, 2]] })).get(0);
        const swapped = signsByQuery(collect({ points, queries: [[0, 2, 1]] })).get(0);
        expect(forward).toBe(1);
        expect(swapped).toBe(-1);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(input);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities).toHaveLength(input.points.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(input)).toEqual(frames);
    });
});
