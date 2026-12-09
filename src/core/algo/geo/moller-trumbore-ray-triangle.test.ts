/**
 * moller-trumbore-ray-triangle.test.ts – Independent plane/barycentric
 * cross-check, barycentric reconstruction property, frame shape, termination,
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./moller-trumbore-ray-triangle";

type Vec3 = [number, number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];

/** Plane intersection followed by an explicit barycentric solve. */
function reference(
    origin: Vec3,
    direction: Vec3,
    triangle: Vec3[],
): { hit: boolean; t: number; u: number; v: number; point: Vec3 } {
    const [v0, v1, v2] = triangle as [Vec3, Vec3, Vec3];
    const e1 = sub(v1, v0);
    const e2 = sub(v2, v0);
    const normal = cross(e1, e2);
    const denom = dot(normal, direction);
    if (Math.abs(denom) < 1e-12) {
        return { hit: false, t: 0, u: 0, v: 0, point: [0, 0, 0] };
    }
    const t = dot(normal, sub(v0, origin)) / denom;
    if (t <= 0) {
        return { hit: false, t, u: 0, v: 0, point: [0, 0, 0] };
    }
    const point = add(origin, scale(direction, t));
    const vp = sub(point, v0);
    const d00 = dot(e1, e1);
    const d01 = dot(e1, e2);
    const d11 = dot(e2, e2);
    const d20 = dot(vp, e1);
    const d21 = dot(vp, e2);
    const denom2 = d00 * d11 - d01 * d01;
    const u = (d11 * d20 - d01 * d21) / denom2;
    const v = (d00 * d21 - d01 * d20) / denom2;
    const hit = u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9;
    return { hit, t, u, v, point };
}

function last(input: unknown) {
    const frames = collect(input);
    return frames[frames.length - 1]!;
}

describe("MollerTrumboreRayTriangle", () => {
    const triangle: Vec3[] = [
        [-1, -1, 1],
        [2, -0.5, 1],
        [-0.5, 2, 1],
    ];

    it("agrees with plane intersection plus a barycentric solve", () => {
        const cases: Array<{ origin: Vec3; direction: Vec3; triangle: Vec3[] }> = [
            { origin: [0, 0, -2], direction: [0.2, 0.1, 1], triangle },
            { origin: [0, 0, -2], direction: [1, 0, 0], triangle },
            { origin: [0, 0, 2], direction: [0, 0, 1], triangle },
            { origin: [0, 0, -2], direction: [3, 3, 1], triangle },
            {
                origin: [1, 1, -1],
                direction: [-0.3, 0.2, 2],
                triangle: [
                    [0, 0, 0],
                    [4, 0, 0],
                    [0, 4, 0],
                ],
            },
        ];
        for (const { origin, direction, triangle: tri } of cases) {
            const expected = reference(origin, direction, tri);
            const result = last({ origin, direction, triangle: tri });
            expect(result.meta["hit"]).toBe(expected.hit);
            if (expected.hit) {
                expect(Number(result.meta["t"])).toBeCloseTo(expected.t, 9);
                expect(Number(result.meta["u"])).toBeCloseTo(expected.u, 9);
                expect(Number(result.meta["v"])).toBeCloseTo(expected.v, 9);
            }
        }
    });

    it("reconstructs the hit point from its barycentric weights", () => {
        const result = last(mod.defaultInput);
        expect(result.meta["hit"]).toBe(true);
        const u = Number(result.meta["u"]);
        const v = Number(result.meta["v"]);
        const w = 1 - u - v;
        const [v0, v1, v2] = triangle as [Vec3, Vec3, Vec3];
        const rebuilt = add(add(scale(v0, w), scale(v1, u)), scale(v2, v));
        expect(rebuilt[0]).toBeCloseTo(Number(result.meta["x"]), 9);
        expect(rebuilt[1]).toBeCloseTo(Number(result.meta["y"]), 9);
        expect(rebuilt[2]).toBeCloseTo(Number(result.meta["z"]), 9);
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
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
