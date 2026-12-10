/**
 * imai-iri-polyline-simplification.test.ts - Exhaustive partition search,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./imai-iri-polyline-simplification";

interface SimplificationInput {
    points: number[][];
    tolerance: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(p: number[], a: number[], b: number[]): number {
    const [px = 0, py = 0] = p;
    const [ax = 0, ay = 0] = a;
    const [bx = 0, by = 0] = b;
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length === 0) return Math.hypot(px - ax, py - ay);
    return Math.abs(dy * (px - ax) - dx * (py - ay)) / length;
}

function error(points: number[][], i: number, j: number): number {
    let worst = 0;
    for (let k = i; k <= j; k += 1) {
        worst = Math.max(worst, distance(points[k] ?? [0, 0], points[i] ?? [0, 0], points[j] ?? [0, 0]));
    }
    return worst;
}

/** Try every subset of cut positions and keep the fewest valid segments. */
function bruteForce({ points, tolerance }: SimplificationInput): number {
    const n = points.length;
    const gaps = n - 1;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << Math.max(0, gaps - 1); mask += 1) {
        const boundaries = [0];
        for (let gap = 1; gap <= gaps - 1; gap += 1) {
            if (((mask >> (gap - 1)) & 1) === 1) boundaries.push(gap);
        }
        boundaries.push(n - 1);
        let ok = true;
        for (let b = 1; b < boundaries.length; b += 1) {
            if (error(points, boundaries[b - 1] ?? 0, boundaries[b] ?? 0) > tolerance) {
                ok = false;
                break;
            }
        }
        if (ok) best = Math.min(best, boundaries.length - 1);
    }
    return best;
}

describe("Imai-Iri Polyline Simplification", () => {
    it("matches exhaustive partition search on the default input", () => {
        const last = collect().at(-1);
        expect(last?.meta.answer).toBe(bruteForce(mod.defaultInput as SimplificationInput));
    });

    it("matches exhaustive partition search on a tighter tolerance", () => {
        const custom: SimplificationInput = {
            points: [
                [0, 0],
                [1, 1],
                [2, 0],
                [3, 2],
                [4, 1],
                [5, 3],
            ],
            tolerance: 0.5,
        };
        const last = collect(custom).at(-1);
        expect(last?.meta.answer).toBe(bruteForce(custom));
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates quickly and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
