/**
 * bitonic-tsp.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bitonic-tsp";

type Pt = [number, number];

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pathLength(points: Pt[], path: number[]): number {
    let total = 0;
    for (let k = 0; k + 1 < path.length; k += 1) {
        total += dist(points[path[k] ?? 0] ?? [0, 0], points[path[k + 1] ?? 0] ?? [0, 0]);
    }
    return total;
}

function bruteForce(points: Pt[]): number {
    const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const n = sorted.length;
    if (n <= 1) {
        return 0;
    }
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << Math.max(0, n - 2); mask += 1) {
        const pathA = [0];
        const pathB = [0];
        for (let k = 1; k <= n - 2; k += 1) {
            if (((mask >> (k - 1)) & 1) === 1) {
                pathA.push(k);
            } else {
                pathB.push(k);
            }
        }
        pathA.push(n - 1);
        pathB.push(n - 1);
        best = Math.min(best, pathLength(sorted, pathA) + pathLength(sorted, pathB));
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

describe("BitonicTSP", () => {
    it("matches brute force over every bitonic split", () => {
        const input = mod.defaultInput as { points: Pt[] };
        const answer = lastFrame().meta.answer;
        expect(typeof answer).toBe("number");
        expect(answer).toBeCloseTo(bruteForce(input.points), 9);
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
        const first = [...collect()].map((f) => f.description);
        const second = [...collect()].map((f) => f.description);
        expect(first).toEqual(second);
    });
});
