/**
 * mean-shift-clustering.test.ts - Mode recovery, assignment and frame checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./mean-shift-clustering";
import type { VisualFrame } from "@/types";

interface Input {
    points: number[][];
    bandwidth: number;
    maxIterations: number;
    tolerance: number;
}

function distance(a: number[], b: number[]): number {
    return Math.sqrt(a.reduce((sum, value, i) => sum + (value - (b[i] ?? 0)) ** 2, 0));
}

function centroid(points: number[][]): number[] {
    const dims = points[0]?.length ?? 2;
    return Array.from({ length: dims }, (_unused, d) => points.reduce((sum, point) => sum + (point[d] ?? 0), 0) / points.length);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Mean shift clustering", () => {
    const input = mod.defaultInput as Input;

    it("finds one mode per separated blob", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const modes = frames[frames.length - 1]?.meta["modes"] as number[][];
        expect(modes.length).toBe(2);
        const left = centroid(input.points.filter((point) => (point[0] ?? 0) < 2));
        const right = centroid(input.points.filter((point) => (point[0] ?? 0) >= 2));
        for (const mode of modes) {
            const nearest = Math.min(distance(mode, left), distance(mode, right));
            expect(nearest).toBeLessThan(0.6);
        }
        const sides = modes.map((mode) => ((mode[0] ?? 0) < 2 ? "left" : "right"));
        expect(new Set(sides).size).toBe(2);
    });

    it("assigns every point to its nearest mode", () => {
        const meta = [...mod.run(input)].at(-1)?.meta;
        const modes = meta?.["modes"] as number[][];
        const assignments = meta?.["assignments"] as number[];
        input.points.forEach((point, i) => {
            let best = 0;
            let bestDist = Infinity;
            modes.forEach((mode, m) => {
                const dist = distance(point, mode);
                if (dist < bestDist) {
                    bestDist = dist;
                    best = m;
                }
            });
            expect(assignments[i]).toBe(best);
        });
    });

    it("draws one assignment edge per point", () => {
        const final = [...mod.run(input)].at(-1) as VisualFrame;
        expect(final.edges.length).toBe(input.points.length);
        expect(new Set(final.edges.map((edge) => edge.id)).size).toBe(input.points.length);
    });

    it("is deterministic", () => {
        const first = [...mod.run(input)].at(-1)?.meta;
        const second = [...mod.run(input)].at(-1)?.meta;
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
