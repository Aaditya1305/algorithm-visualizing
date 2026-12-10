/**
 * doubly-connected-edge-list.test.ts - Independent shoelace areas, face
 * partition of half-edges, Euler formula, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./doubly-connected-edge-list";

type Pt = [number, number];

const input = mod.defaultInput as { points: Pt[]; edges: Array<[number, number]> };

function collect(value: unknown) {
    return [...mod.run(value)];
}

function vertexOf(id: string): number {
    return Number(id.split("-")[1]);
}

interface FaceRecord {
    id: number;
    area: number;
    cycle: Array<[number, number]>;
}

/** Rebuild each face from its frame edges and recompute the shoelace area. */
function faces(frames: ReturnType<typeof collect>): FaceRecord[] {
    const records = new Map<number, FaceRecord>();
    for (const frame of frames) {
        const face = frame.meta["face"];
        const area = frame.meta["signedArea"];
        if (face === undefined || area === undefined) continue;
        const cycle = frame.edges.map(
            (edge) => [vertexOf(edge.sourceId), vertexOf(edge.targetId)] as [number, number],
        );
        let shoelace = 0;
        for (const [u, v] of cycle) {
            const a = input.points[u]!;
            const b = input.points[v]!;
            shoelace += a[0] * b[1] - b[0] * a[1];
        }
        records.set(Number(face), {
            id: Number(face),
            area: Number(area),
            cycle,
        });
        expect(shoelace / 2).toBeCloseTo(Number(area), 9);
    }
    return [...records.values()];
}

describe("DoublyConnectedEdgeList", () => {
    it("partitions the half-edges into closed face cycles with areas summing to zero", () => {
        const frames = collect(input);
        const found = faces(frames);
        expect(found).toHaveLength(3);

        const seen = new Map<string, number>();
        for (const face of found) {
            expect(face.cycle.length).toBeGreaterThan(0);
            for (let k = 0; k < face.cycle.length; k += 1) {
                const [u, v] = face.cycle[k]!;
                const [nextU] = face.cycle[(k + 1) % face.cycle.length]!;
                expect(v).toBe(nextU);
                const key = `${u}-${v}`;
                seen.set(key, (seen.get(key) ?? 0) + 1);
            }
        }
        expect(seen.size).toBe(input.edges.length * 2);
        for (const count of seen.values()) expect(count).toBe(1);

        const areas = found.map((face) => face.area).sort((a, b) => a - b);
        expect(areas[0]).toBeLessThan(0);
        expect(areas.filter((area) => area < 0)).toHaveLength(1);
        expect(areas.reduce((sum, area) => sum + area, 0)).toBeCloseTo(0, 9);
        expect(areas).toEqual([-16, 8, 8]);
    });

    it("satisfies the Euler formula", () => {
        const frames = collect(input);
        const final = frames[frames.length - 1]!;
        expect(final.meta["faces"]).toBe(3);
        expect(final.meta["euler"]).toBe(2);
        expect(input.points.length - input.edges.length + 3).toBe(2);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(input);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            const edgeIds = new Set<string>();
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(edgeIds.has(edge.id)).toBe(false);
                edgeIds.add(edge.id);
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
