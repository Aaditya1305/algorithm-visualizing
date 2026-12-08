/**
 * radial-basis-function-network.test.ts - Normal-equation residual, fit error,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./radial-basis-function-network";
import type { VisualFrame } from "@/types";

type Point = [number, number];

const defaultPoints: Point[] = Array.from({ length: 11 }, (_unused, i) => {
    const x = -3 + (6 * i) / 10;
    return [x, Math.sin(x) + 0.05 * Math.cos(3 * x)];
});

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("RadialBasisFunctionNetwork", () => {
    it("covers every pseudocode line and keeps entities well formed", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber ?? -1);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_line, index) => index));
    });

    it("solves the normal equations and fits the smooth target", () => {
        const frames = framesOf(mod.defaultInput);
        const meta = frames.at(-1)?.meta ?? {};
        const weights = meta["weights"] as number[];
        const centerPositions = meta["centerPositions"] as number[];
        const sigma = Number(meta["sigma"]);
        const ridge = Number(meta["ridge"]);
        const predictions = meta["predictions"] as number[];
        expect(predictions.length).toBe(defaultPoints.length);

        const dim = centerPositions.length + 1;
        const design = defaultPoints.map(([x]) => [
            ...centerPositions.map((center) => Math.exp(-((x - center) ** 2) / (2 * sigma * sigma))),
            1,
        ]);
        for (let a = 0; a < dim; a += 1) {
            // Recompute the a-th entry of A w - b directly.
            let aw = ridge * (weights[a] ?? 0);
            let b = 0;
            for (let i = 0; i < design.length; i += 1) {
                const row = design[i] ?? [];
                const target = defaultPoints[i]?.[1] ?? 0;
                const inner = row.reduce((sum, value, c) => sum + value * (weights[c] ?? 0), 0);
                aw += (row[a] ?? 0) * inner;
                b += (row[a] ?? 0) * target;
            }
            expect(Math.abs(aw - b)).toBeLessThan(1e-6);
        }

        const mse = Number(meta["mse"]);
        expect(mse).toBeLessThan(0.02);
        for (let i = 0; i < predictions.length; i += 1) {
            expect(predictions[i]).toBeCloseTo(
                design[i]!.reduce((sum, value, b) => sum + value * (weights[b] ?? 0), 0),
                9,
            );
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
