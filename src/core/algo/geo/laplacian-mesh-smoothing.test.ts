/**
 * laplacian-mesh-smoothing.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./laplacian-mesh-smoothing";

type Pt = [number, number];

interface Input {
    vertices: Pt[];
    edges: Array<[number, number]>;
    lambda: number;
    iterations: number;
}

function centroid(points: Pt[]): Pt {
    const sum = points.reduce<Pt>((acc, point) => [acc[0] + point[0], acc[1] + point[1]], [0, 0]);
    return [sum[0] / points.length, sum[1] / points.length];
}

function spread(points: Pt[]): number {
    const center = centroid(points);
    return points.reduce((acc, point) => acc + (point[0] - center[0]) ** 2 + (point[1] - center[1]) ** 2, 0);
}

function collect(): Generator<VisualFrame, void, unknown> {
    return mod.run(mod.defaultInput);
}

function snapshots(): Pt[][] {
    const result: Pt[][] = [];
    for (const frame of collect()) {
        if (frame.codeLineNumber === 5 || frame.codeLineNumber === 6) {
            const vertices = frame.meta.vertices as number[][];
            result.push(vertices.map((point) => [point[0] ?? 0, point[1] ?? 0]));
        }
    }
    return result;
}

describe("LaplacianMeshSmoothing", () => {
    it("preserves the centroid at every iteration", () => {
        const input = mod.defaultInput as Input;
        const expected = centroid(input.vertices);
        for (const points of snapshots()) {
            const center = centroid(points);
            expect(center[0]).toBeCloseTo(expected[0], 9);
            expect(center[1]).toBeCloseTo(expected[1], 9);
        }
    });

    it("does not increase the spread of the mesh", () => {
        const input = mod.defaultInput as Input;
        let previous = spread(input.vertices);
        for (const points of snapshots()) {
            const current = spread(points);
            expect(current).toBeLessThanOrEqual(previous + 1e-9);
            previous = current;
        }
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

    it("terminates and is deterministic", () => {
        const first = [...collect()].map((f) => f.description);
        const second = [...collect()].map((f) => f.description);
        expect(first.length).toBeGreaterThan(0);
        expect(first).toEqual(second);
    });
});
