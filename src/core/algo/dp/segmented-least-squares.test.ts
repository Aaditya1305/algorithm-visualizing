/**
 * segmented-least-squares.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./segmented-least-squares";

type Pt = [number, number];

function squaredError(points: Pt[], from: number, to: number): number {
    const count = to - from;
    if (count <= 1) {
        return 0;
    }
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let k = from; k < to; k += 1) {
        const [x, y] = points[k] ?? [0, 0];
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
    }
    const den = count * sxx - sx * sx;
    if (Math.abs(den) < 1e-12) {
        const meanX = sx / count;
        let error = 0;
        for (let k = from; k < to; k += 1) {
            const x = points[k]?.[0] ?? 0;
            error += (x - meanX) ** 2;
        }
        return error;
    }
    const slope = (count * sxy - sx * sy) / den;
    const intercept = (sy - slope * sx) / count;
    let error = 0;
    for (let k = from; k < to; k += 1) {
        const [x, y] = points[k] ?? [0, 0];
        error += (y - (slope * x + intercept)) ** 2;
    }
    return error;
}

function bruteForce(points: Pt[], penalty: number): number {
    const n = points.length;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << Math.max(0, n - 1); mask += 1) {
        let cost = 0;
        let start = 0;
        for (let k = 0; k < n; k += 1) {
            const isCut = k === n - 1 || ((mask >> k) & 1) === 1;
            if (isCut) {
                cost += penalty + squaredError(points, start, k + 1);
                start = k + 1;
            }
        }
        best = Math.min(best, cost);
    }
    return best;
}

function collect(): Generator<VisualFrame, void, unknown> {
    return mod.run(mod.defaultInput);
}

function lastFrame(): VisualFrame {
    let last: VisualFrame | undefined;
    for (const frame of collect()) {
        last = frame;
    }
    if (!last) {
        throw new Error("no frames");
    }
    return last;
}

describe("SegmentedLeastSquares", () => {
    it("matches brute force over every partition", () => {
        const input = mod.defaultInput as { points: Pt[]; penalty: number };
        const answer = lastFrame().meta.answer;
        expect(typeof answer).toBe("number");
        expect(answer).toBeCloseTo(bruteForce(input.points, input.penalty), 9);
    });

    it("emits well-formed frames", () => {
        const frames = [...collect()];
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect([...collect()].length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = [...collect()].map((f) => `${f.codeLineNumber}:${f.description}`);
        const second = [...collect()].map((f) => `${f.codeLineNumber}:${f.description}`);
        expect(first).toEqual(second);
    });
});
