/**
 * straight-skeleton.test.ts – bisector equidistance, containment, monotone
 * offset area, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./straight-skeleton";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

interface Segment {
    a: Pt;
    b: Pt;
}

function readSegments(frames: VisualFrame[]): Segment[] {
    const last = frames[frames.length - 1];
    if (!last) return [];
    const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
    const segments: Segment[] = [];
    for (const edge of last.edges) {
        if (!edge.id.startsWith("ske-")) continue;
        const a = byId.get(edge.sourceId);
        const b = byId.get(edge.targetId);
        if (!a || !b) continue;
        segments.push({
            a: [Number(a.metadata["x"]), Number(a.metadata["y"])],
            b: [Number(b.metadata["x"]), Number(b.metadata["y"])],
        });
    }
    return segments;
}

function lineDistance(p: Pt, a: Pt, b: Pt): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    return Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / (Math.hypot(dx, dy) || 1);
}

function insideConvex(p: Pt, polygon: Pt[]): boolean {
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Pt;
        const b = polygon[(i + 1) % polygon.length] as Pt;
        const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
        if (cross < -1e-6) return false;
    }
    return true;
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
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("StraightSkeleton", () => {
    it("places every skeleton point on a bisector inside the polygon", () => {
        const polygon = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const segments = readSegments(frames);
        expect(segments.length).toBeGreaterThan(0);
        let total = 0;
        for (const segment of segments) {
            total += Math.hypot(segment.b[0] - segment.a[0], segment.b[1] - segment.a[1]);
            const mid: Pt = [(segment.a[0] + segment.b[0]) / 2, (segment.a[1] + segment.b[1]) / 2];
            expect(insideConvex(mid, polygon)).toBe(true);
            const distances = polygon
                .map((_, index) => lineDistance(mid, polygon[index] as Pt, polygon[(index + 1) % polygon.length] as Pt))
                .sort((x, y) => x - y);
            expect(Math.abs((distances[0] as number) - (distances[1] as number))).toBeLessThan(1e-6);
        }
        expect(total).toBeGreaterThan(0);
    });

    it("shrinks the offset area monotonically to zero", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const areas = frames
            .filter((frame) => frame.codeLineNumber === 4)
            .map((frame) => Number(frame.meta["area"]));
        expect(areas.length).toBeGreaterThan(0);
        for (let i = 1; i < areas.length; i += 1) {
            expect(areas[i] as number).toBeLessThanOrEqual((areas[i - 1] as number) + 1e-6);
        }
        expect(areas[areas.length - 1] as number).toBeLessThan(1e-6);
    });

    it("draws the original polygon in every frame", () => {
        const polygon = (mod.defaultInput as { polygon: Pt[] }).polygon;
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            expect(frame.entities.filter((entity) => entity.id.startsWith("poly-")).length).toBe(polygon.length);
            expect(frame.edges.filter((edge) => edge.id.startsWith("pedge-")).length).toBe(polygon.length);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(readSegments(first)).toEqual(readSegments(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
