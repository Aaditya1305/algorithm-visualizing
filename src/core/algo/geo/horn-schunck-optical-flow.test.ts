/**
 * horn-schunck-optical-flow.test.ts – one-iteration oracle, translation
 * direction, zero-gradient case, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./horn-schunck-optical-flow";
import type { VisualFrame } from "@/types";

interface Flow {
    u: number[][];
    v: number[][];
}

function readFlow(frames: VisualFrame[]): Flow {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const u = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const v = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        const r = Number(entity.metadata["row"]);
        const c = Number(entity.metadata["col"]);
        (u[r] as number[])[c] = Number(entity.metadata["u"]);
        (v[r] as number[])[c] = Number(entity.metadata["v"]);
    }
    return { u, v };
}

function clampIndex(value: number, limit: number): number {
    return Math.min(Math.max(value, 0), limit - 1);
}

/** One Horn-Schunck sweep from zero flow, written out by hand. */
function oneIteration(frame1: number[][], frame2: number[][], alpha: number): Flow {
    const rows = frame1.length;
    const cols = frame1[0]?.length ?? 0;
    const at = (image: number[][], r: number, c: number): number =>
        image[clampIndex(r, image.length)]?.[clampIndex(c, image[0]?.length ?? 0)] ?? 0;
    const u = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const v = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            const center = (at(frame1, r, c) + at(frame2, r, c)) / 2;
            const ix = (at(frame1, r, c + 1) + at(frame2, r, c + 1) - at(frame1, r, c - 1) - at(frame2, r, c - 1)) / 4;
            const iy = (at(frame1, r + 1, c) + at(frame2, r + 1, c) - at(frame1, r - 1, c) - at(frame2, r - 1, c)) / 4;
            const it = at(frame2, r, c) - at(frame1, r, c);
            const denominator = alpha * alpha + ix * ix + iy * iy;
            (u[r] as number[])[c] = -ix * it / denominator;
            (v[r] as number[])[c] = -iy * it / denominator;
            expect(center).toBeGreaterThanOrEqual(0);
        }
    }
    return { u, v };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        for (const entity of frame.entities) {
            expect(Number.isFinite(Number(entity.metadata["u"]))).toBe(true);
            expect(Number.isFinite(Number(entity.metadata["v"]))).toBe(true);
        }
    });
}

describe("HornSchunckOpticalFlow", () => {
    it("matches a hand-written single iteration", () => {
        const frame1 = [
            [10, 20, 30, 40, 50],
            [20, 60, 90, 60, 20],
            [30, 90, 150, 90, 30],
            [20, 60, 90, 60, 20],
            [10, 20, 30, 40, 50],
        ];
        const frame2 = frame1.map((row) => row.map((_, c) => (c === 0 ? (row[0] as number) : (row[c - 1] as number))));
        const alpha = 0.8;
        const frames = [...mod.run({ frame1, frame2, alpha, iterations: 1 })];
        checkFrames(frames);
        const expected = oneIteration(frame1, frame2, alpha);
        const actual = readFlow(frames);
        for (let r = 0; r < frame1.length; r += 1) {
            for (let c = 0; c < (frame1[0]?.length ?? 0); c += 1) {
                expect(actual.u[r]?.[c]).toBeCloseTo(expected.u[r]?.[c] as number, 5);
                expect(actual.v[r]?.[c]).toBeCloseTo(expected.v[r]?.[c] as number, 5);
            }
        }
    });

    it("reports rightward motion for a rightward-shifted texture", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const flow = readFlow(frames);
        const meanU = flow.u.flat().reduce((a, b) => a + b, 0) / flow.u.flat().length;
        expect(meanU).toBeGreaterThan(0);
    });

    it("leaves a constant image pair at zero flow", () => {
        const constant = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 120));
        const frames = [...mod.run({ frame1: constant, frame2: constant, alpha: 1, iterations: 4 })];
        const flow = readFlow(frames);
        expect(flow.u.flat().every((value) => Math.abs(value) < 1e-9)).toBe(true);
        expect(flow.v.flat().every((value) => Math.abs(value) < 1e-9)).toBe(true);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(readFlow(first)).toEqual(readFlow(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
