/**
 * inverse-distance-weighting-interpolation.test.ts – Reference formula,
 * convex-combination property, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./inverse-distance-weighting-interpolation";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

interface IdwInput {
    points: Pt[];
    values: number[];
    query: Pt;
    power: number;
}

function reference(input: IdwInput): number {
    const { points, values, query, power } = input;
    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < points.length; i += 1) {
        const p = points[i] ?? [0, 0];
        const d = Math.hypot(query[0] - p[0], query[1] - p[1]);
        if (d === 0) return values[i] ?? 0;
        const w = 1 / d ** power;
        numerator += w * (values[i] ?? 0);
        denominator += w;
    }
    return points.length === 0 ? 0 : numerator / denominator;
}

function checkFrames(frames: VisualFrame[]): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("InverseDistanceWeighting", () => {
    it("matches the direct formula on the default input", () => {
        const input = mod.defaultInput as IdwInput;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        expect(Number(frames[frames.length - 1]?.meta["estimate"])).toBeCloseTo(reference(input), 9);
    });

    it("stays inside the value range and is exact at a sample", () => {
        const cases: IdwInput[] = [
            { points: [[0, 0], [4, 0], [0, 4], [4, 4]], values: [1, 2, 3, 4], query: [2, 2], power: 2 },
            { points: [[0, 0], [4, 0], [0, 4], [4, 4]], values: [1, 2, 3, 4], query: [0, 0], power: 2 },
            { points: [[1, 1], [5, 2], [2, 6]], values: [-3, 7, 2], query: [3, 3], power: 3 },
            { points: [[2, 2]], values: [9], query: [10, 10], power: 1 },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const estimate = Number(frames[frames.length - 1]?.meta["estimate"]);
            const min = Math.min(...input.values);
            const max = Math.max(...input.values);
            expect(estimate).toBeGreaterThanOrEqual(min - 1e-9);
            expect(estimate).toBeLessThanOrEqual(max + 1e-9);
            expect(estimate).toBeCloseTo(reference(input), 9);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => frame.meta["estimate"] ?? null)).toEqual(
            second.map((frame) => frame.meta["estimate"] ?? null),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
