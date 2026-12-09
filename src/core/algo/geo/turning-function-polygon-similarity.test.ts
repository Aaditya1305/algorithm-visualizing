/**
 * turning-function-polygon-similarity.test.ts - Independent sampled oracle,
 * invariance under similarity transforms, self-distance, symmetry, frame
 * shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./turning-function-polygon-similarity";

type Pt = [number, number];

const input = mod.defaultInput as { a: Pt[]; b: Pt[] };

function collect(value: unknown) {
    return [...mod.run(value)];
}

function finalDistance(frames: ReturnType<typeof collect>): number {
    const final = frames[frames.length - 1]!;
    return Number(final.meta["answer"]);
}

/** Independent unwrapped direction profile at normalized arc length s. */
function profile(polygon: Pt[], s: number): number {
    const n = polygon.length;
    const lengths: number[] = [];
    const directions: number[] = [];
    for (let k = 0; k < n; k += 1) {
        const a = polygon[k]!;
        const b = polygon[(k + 1) % n]!;
        lengths.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
        directions.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    }
    const total = lengths.reduce((sum, value) => sum + value, 0);
    let target = s * total;
    let edge = 0;
    while (edge < n - 1 && target >= lengths[edge]!) {
        target -= lengths[edge]!;
        edge += 1;
    }
    let value = directions[0]!;
    for (let k = 1; k <= edge; k += 1) {
        let delta = directions[k]! - directions[k - 1]!;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta <= -Math.PI) delta += 2 * Math.PI;
        value += delta;
    }
    return value;
}

/** Dense sampled estimate of the minimized L2 turning-function distance. */
function sampledDistance(a: Pt[], b: Pt[], samples = 1500, shifts = 1500): number {
    let best = Infinity;
    for (let q = 0; q < shifts; q += 1) {
        const shift = q / shifts;
        let sum = 0;
        let square = 0;
        for (let k = 0; k < samples; k += 1) {
            const s = (k + 0.5) / samples;
            const position = s + shift;
            const wrapped = position >= 1 ? 1 : 0;
            const difference =
                profile(a, s) - (profile(b, position - wrapped) + wrapped * 2 * Math.PI);
            sum += difference;
            square += difference * difference;
        }
        const mean = sum / samples;
        const integral = square / samples - mean * mean;
        if (integral < best) best = integral;
    }
    return Math.sqrt(Math.max(0, best));
}

function rotateScaleTranslate(polygon: Pt[], angle: number, scale: number, offset: Pt): Pt[] {
    return polygon.map(([x, y]) => [
        offset[0] + scale * (x * Math.cos(angle) - y * Math.sin(angle)),
        offset[1] + scale * (x * Math.sin(angle) + y * Math.cos(angle)),
    ] as Pt);
}

describe("TurningFunctionPolygonSimilarity", () => {
    it("matches a dense sampled oracle on the default pair", () => {
        const frames = collect(input);
        const reported = finalDistance(frames);
        const oracle = sampledDistance(input.a, input.b);
        expect(Math.abs(reported - oracle)).toBeLessThan(0.03);
        const bestShift = Number(frames[frames.length - 1]!.meta["bestShift"]);
        expect(bestShift).toBeGreaterThanOrEqual(0);
        expect(bestShift).toBeLessThan(1);
    });

    it("is zero for identical and similar polygons", () => {
        expect(finalDistance(collect({ a: input.a, b: input.a }))).toBeLessThan(1e-9);
        const transformed = rotateScaleTranslate(input.a, 0.7, 2.3, [5, -4]);
        expect(finalDistance(collect({ a: input.a, b: transformed }))).toBeLessThan(1e-6);
    });

    it("is positive for genuinely different shapes", () => {
        const thin: Pt[] = [
            [0, 0],
            [4, 0],
            [4, 0.5],
            [0, 0.5],
        ];
        expect(finalDistance(collect({ a: input.a, b: thin }))).toBeGreaterThan(0.1);
    });

    it("is symmetric and reports a total turn of 2 pi", () => {
        const forward = finalDistance(collect({ a: input.a, b: input.b }));
        const backward = finalDistance(collect({ a: input.b, b: input.a }));
        expect(Math.abs(forward - backward)).toBeLessThan(0.03);

        const frames = collect(input);
        const final = frames[frames.length - 1]!;
        expect(Math.abs(Math.abs(Number(final.meta["totalTurnA"])) - 2 * Math.PI)).toBeLessThan(1e-9);
        expect(Math.abs(Math.abs(Number(final.meta["totalTurnB"])) - 2 * Math.PI)).toBeLessThan(1e-9);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(input);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(input)).toEqual(frames);
    });
});
