/**
 * vietoris-rips-filtration.test.ts - Brute-force simplex counts, nested
 * filtration, complete simplex, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./vietoris-rips-filtration";

type Pt = [number, number];

const points = (mod.defaultInput as { points: Pt[] }).points;

function collect(input: unknown) {
    return [...mod.run(input)];
}

function distance(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Brute-force count of triangles with every pair at most r apart. */
function bruteTriangles(r: number): number {
    let count = 0;
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            for (let k = j + 1; k < points.length; k += 1) {
                if (
                    distance(points[i]!, points[j]!) <= r &&
                    distance(points[j]!, points[k]!) <= r &&
                    distance(points[i]!, points[k]!) <= r
                ) {
                    count += 1;
                }
            }
        }
    }
    return count;
}

function bruteEdges(r: number): Set<string> {
    const edges = new Set<string>();
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            if (distance(points[i]!, points[j]!) <= r) edges.add(`e-${i}-${j}`);
        }
    }
    return edges;
}

describe("VietorisRipsFiltration", () => {
    it("matches brute-force edge and triangle counts at every radius", () => {
        const frames = collect(mod.defaultInput);
        let previousEdges = -1;
        for (const frame of frames) {
            const r = Number(frame.meta["radius"]);
            const edgeIds = new Set(frame.edges.map((edge) => edge.id));
            expect(edgeIds).toEqual(bruteEdges(r));
            expect(Number(frame.meta["edges"])).toBe(edgeIds.size);
            expect(Number(frame.meta["triangles"])).toBe(bruteTriangles(r));
            expect(Number(frame.meta["edges"])).toBeGreaterThanOrEqual(previousEdges);
            previousEdges = Number(frame.meta["edges"]);
        }
    });

    it("ends with the complete simplex", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        expect(final.meta["complete"]).toBe(true);
        const n = points.length;
        expect(final.meta["edges"]).toBe((n * (n - 1)) / 2);
        expect(final.meta["triangles"]).toBe((n * (n - 1) * (n - 2)) / 6);
    });

    it("emits well-formed graph frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(points.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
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
