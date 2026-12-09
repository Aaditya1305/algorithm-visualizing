/**
 * great-circle-distance-haversine.test.ts - Cross-check against the 3D angle.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./great-circle-distance-haversine";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function toVector(p: Pt): [number, number, number] {
    const lat = (p[0] * Math.PI) / 180;
    const lon = (p[1] * Math.PI) / 180;
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
}

function chordDistance(a: Pt, b: Pt, radius: number): number {
    const u = toVector(a);
    const v = toVector(b);
    const dot = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
    return radius * Math.acos(dot);
}

function finalDistance(frames: VisualFrame[]): number {
    return frames[frames.length - 1]?.meta.distance as number;
}

describe("GreatCircleDistanceHaversine", () => {
    it("agrees with the vector-angle formula", () => {
        const cases: Array<[Pt, Pt]> = [
            [
                [0, 0],
                [0, 90],
            ],
            [
                [10, 20],
                [-30, 150],
            ],
            [
                [40.7128, -74.006],
                [51.5074, -0.1278],
            ],
            [
                [-33.8688, 151.2093],
                [37.7749, -122.4194],
            ],
        ];
        for (const [a, b] of cases) {
            const expected = chordDistance(a, b, 6371);
            expect(finalDistance(collect({ from: a, to: b, radius: 6371 }))).toBeCloseTo(
                expected,
                6,
            );
        }
    });

    it("keeps symmetry, zero distance, and the triangle inequality", () => {
        const a: Pt = [12, 34];
        const b: Pt = [-5, 77];
        const c: Pt = [45, 10];
        const ab = finalDistance(collect({ from: a, to: b, radius: 1 }));
        const ba = finalDistance(collect({ from: b, to: a, radius: 1 }));
        const aa = finalDistance(collect({ from: a, to: a, radius: 1 }));
        const ac = finalDistance(collect({ from: a, to: c, radius: 1 }));
        const cb = finalDistance(collect({ from: c, to: b, radius: 1 }));
        expect(ab).toBeCloseTo(ba, 12);
        expect(aa).toBeCloseTo(0, 12);
        expect(ab).toBeLessThanOrEqual(ac + cb + 1e-12);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
