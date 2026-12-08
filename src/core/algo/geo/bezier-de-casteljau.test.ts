/**
 * bezier-de-casteljau.test.ts – Bernstein-basis cross-check, endpoint and
 * convex-hull properties, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./bezier-de-casteljau";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function binomial(n: number, k: number): number {
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return result;
}

/** Direct Bernstein-basis evaluation, an independent formula. */
function bernstein(control: Pt[], t: number): Pt {
    const n = control.length - 1;
    let x = 0;
    let y = 0;
    for (let i = 0; i <= n; i += 1) {
        const weight = binomial(n, i) * (1 - t) ** (n - i) * t ** i;
        x += weight * (control[i] as Pt)[0];
        y += weight * (control[i] as Pt)[1];
    }
    return [x, y];
}

function result(control: Pt[], t: number): Pt {
    const frames = collect({ control, t });
    const last = frames[frames.length - 1]!;
    return [Number(last.meta["x"]), Number(last.meta["y"])];
}

describe("BezierDeCasteljau", () => {
    it("matches the Bernstein-basis evaluation", () => {
        const cases: Array<{ control: Pt[]; t: number }> = [
            { control: [[0, 0], [2, 6], [6, 6], [8, 0]], t: 0.5 },
            { control: [[0, 0], [2, 6], [6, 6], [8, 0]], t: 0 },
            { control: [[0, 0], [2, 6], [6, 6], [8, 0]], t: 1 },
            { control: [[0, 0], [2, 6], [6, 6], [8, 0]], t: 0.25 },
            { control: [[1, 1], [4, -2], [-3, 5], [2, 2], [6, 6]], t: 0.37 },
            { control: [[-2, 3], [5, 1], [0, 7]], t: 0.8 },
        ];
        for (const { control, t } of cases) {
            const [x, y] = result(control, t);
            const [ex, ey] = bernstein(control, t);
            expect(x).toBeCloseTo(ex, 6);
            expect(y).toBeCloseTo(ey, 6);
        }
    });

    it("hits the endpoints and stays in the control hull for t in [0, 1]", () => {
        const control: Pt[] = [[0, 0], [2, 6], [6, 6], [8, 0]];
        expect(result(control, 0)).toEqual(control[0]);
        expect(result(control, 1)).toEqual(control[control.length - 1]);

        const minX = Math.min(...control.map((p) => p[0]));
        const maxX = Math.max(...control.map((p) => p[0]));
        const minY = Math.min(...control.map((p) => p[1]));
        const maxY = Math.max(...control.map((p) => p[1]));
        for (const t of [0, 0.1, 0.5, 0.9, 1]) {
            const [x, y] = result(control, t);
            expect(x).toBeGreaterThanOrEqual(minX - 1e-9);
            expect(x).toBeLessThanOrEqual(maxX + 1e-9);
            expect(y).toBeGreaterThanOrEqual(minY - 1e-9);
            expect(y).toBeLessThanOrEqual(maxY + 1e-9);
        }
    });

    it("emits well-formed point frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["x"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
