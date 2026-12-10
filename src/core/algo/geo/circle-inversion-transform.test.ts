/**
 * circle-inversion-transform.test.ts - Involution, distance product, fixed
 * points, degenerate input, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./circle-inversion-transform";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent inversion formula, written directly from the definition. */
function invert(point: Pt, center: Pt, radius: number): Pt {
    const dx = point[0] - center[0];
    const dy = point[1] - center[1];
    const d2 = dx * dx + dy * dy;
    const k = (radius * radius) / d2;
    return [center[0] + k * dx, center[1] + k * dy];
}

describe("CircleInversion", () => {
    it("is an involution and preserves the distance product", () => {
        const center: Pt = [0, 0];
        const radius = 3;
        const points: Pt[] = [
            [1, 1],
            [2, -0.5],
            [-1.5, 2],
            [3, 0],
            [0.5, -2.5],
        ];
        const frames = collect({ center, radius, points });
        const final = frames[frames.length - 1]!;
        const images = final.meta["imagesFinal"] as Array<Pt | null>;
        expect(images).toHaveLength(points.length);
        for (let i = 0; i < points.length; i += 1) {
            const point = points[i]!;
            const image = images[i]!;
            const expected = invert(point, center, radius);
            expect(image[0]).toBeCloseTo(expected[0], 9);
            expect(image[1]).toBeCloseTo(expected[1], 9);
            const d1 = Math.hypot(point[0], point[1]);
            const d2 = Math.hypot(image[0], image[1]);
            expect(d1 * d2).toBeCloseTo(radius * radius, 9);
            const roundTrip = invert(image, center, radius);
            expect(roundTrip[0]).toBeCloseTo(point[0], 9);
            expect(roundTrip[1]).toBeCloseTo(point[1], 9);
        }
    });

    it("fixes points on the inversion circle", () => {
        const frames = collect({
            center: [0, 0],
            radius: 2,
            points: [
                [2, 0],
                [0, -2],
                [-2, 0],
            ],
        });
        const images = frames[frames.length - 1]!.meta["imagesFinal"] as Array<
            Pt | null
        >;
        expect(images[0]![0]).toBeCloseTo(2, 9);
        expect(images[0]![1]).toBeCloseTo(0, 9);
        expect(images[1]![0]).toBeCloseTo(0, 9);
        expect(images[1]![1]).toBeCloseTo(-2, 9);
        expect(images[2]![0]).toBeCloseTo(-2, 9);
    });

    it("skips the center without throwing", () => {
        const frames = collect({
            center: [0, 0],
            radius: 2,
            points: [
                [0, 0],
                [1, 0],
            ],
        });
        const final = frames[frames.length - 1]!;
        expect(final.meta["imageCount"]).toBe(1);
        const images = final.meta["imagesFinal"] as Array<Pt | null>;
        expect(images[0]).toBeNull();
        expect(images[1]).toEqual([4, 0]);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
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
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(mod.defaultInput)).toEqual(frames);
    });
});
