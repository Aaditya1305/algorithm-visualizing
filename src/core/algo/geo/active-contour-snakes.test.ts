/**
 * active-contour-snakes.test.ts – per-move argmin oracle, closure, bounds,
 * convergence toward the object radius, frame shape, termination and
 * determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./active-contour-snakes";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

function clampIndex(value: number, limit: number): number {
    return Math.min(Math.max(value, 0), limit - 1);
}

function gradient(image: number[][]): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number => image[clampIndex(r, rows)]?.[clampIndex(c, cols)] ?? 0;
    const raw = Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => Math.hypot((at(r, c + 1) - at(r, c - 1)) / 2, (at(r + 1, c) - at(r - 1, c)) / 2)),
    );
    const max = Math.max(1e-9, ...raw.flat());
    return raw.map((row) => row.map((value) => value / max));
}

function energy(candidate: Pt, prev: Pt, next: Pt, external: number, alpha: number, beta: number, gamma: number): number {
    const continuity = (candidate[0] - prev[0]) ** 2 + (candidate[1] - prev[1]) ** 2;
    const curvature = (prev[0] - 2 * candidate[0] + next[0]) ** 2 + (prev[1] - 2 * candidate[1] + next[1]) ** 2;
    return alpha * continuity + beta * curvature - gamma * external;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("ActiveContourSnakes", () => {
    it("accepts only the strict local-energy minimum among the nine candidates", () => {
        const input = mod.defaultInput as {
            image: number[][];
            alpha: number;
            beta: number;
            gamma: number;
        };
        const grad = gradient(input.image);
        const rows = input.image.length;
        const cols = input.image[0]?.length ?? 0;
        const externalAt = (p: Pt): number => grad[clampIndex(p[1], rows)]?.[clampIndex(p[0], cols)] ?? 0;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);

        let moves = 0;
        for (const frame of frames) {
            if (frame.codeLineNumber !== 5) continue;
            const meta = frame.meta;
            const prev: Pt = [Number(meta["prevX"]), Number(meta["prevY"])];
            const next: Pt = [Number(meta["nextX"]), Number(meta["nextY"])];
            const from: Pt = [Number(meta["fromX"]), Number(meta["fromY"])];
            const to: Pt = [Number(meta["toX"]), Number(meta["toY"])];
            let best: Pt = from;
            let bestEnergy = energy(from, prev, next, externalAt(from), input.alpha, input.beta, input.gamma);
            for (let dy = -1; dy <= 1; dy += 1) {
                for (let dx = -1; dx <= 1; dx += 1) {
                    const candidate: Pt = [clampIndex(from[0] + dx, cols), clampIndex(from[1] + dy, rows)];
                    const value = energy(candidate, prev, next, externalAt(candidate), input.alpha, input.beta, input.gamma);
                    if (value < bestEnergy) {
                        bestEnergy = value;
                        best = candidate;
                    }
                }
            }
            expect(to).toEqual(best);
            expect(Number(meta["after"])).toBeCloseTo(bestEnergy, 5);
            expect(Number(meta["after"])).toBeLessThanOrEqual(Number(meta["before"]) + 1e-9);
            moves += 1;
        }
        expect(moves).toBeGreaterThan(0);
    });

    it("keeps the contour closed and inside the image", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const rows = (mod.defaultInput as { image: number[][] }).image.length;
        const cols = (mod.defaultInput as { image: number[][] }).image[0]?.length ?? 0;
        for (const frame of frames) {
            const n = frame.entities.length;
            expect(frame.edges.length).toBe(n);
            for (const entity of frame.entities) {
                const x = Number(entity.metadata["x"]);
                const y = Number(entity.metadata["y"]);
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThan(cols);
                expect(y).toBeGreaterThanOrEqual(0);
                expect(y).toBeLessThan(rows);
            }
            for (const entity of frame.entities) {
                const incident = frame.edges.filter((edge) => edge.sourceId === entity.id || edge.targetId === entity.id);
                expect(incident.length).toBe(2);
            }
        }
    });

    it("moves the contour closer to the object radius", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const initial = Number(frames[0]?.meta["radius"]);
        const final = Number(frames[frames.length - 1]?.meta["radius"]);
        expect(initial).toBeGreaterThan(6);
        expect(Math.abs(final - 6)).toBeLessThan(Math.abs(initial - 6));
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first[first.length - 1]?.entities.map((entity) => entity.value)).toEqual(
            second[second.length - 1]?.entities.map((entity) => entity.value),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
