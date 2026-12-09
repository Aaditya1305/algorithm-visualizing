/**
 * order-2-voronoi.test.ts - Membership cross-check against two-nearest sites.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./order-2-voronoi";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function inside(poly: number[][], p: Pt): boolean {
    if (poly.length < 3) return false;
    let sign = 0;
    for (let i = 0; i < poly.length; i += 1) {
        const a = poly[i] ?? [0, 0];
        const b = poly[(i + 1) % poly.length] ?? [0, 0];
        const cross = (b[0]! - a[0]!) * (p[1] - a[1]!) - (b[1]! - a[1]!) * (p[0] - a[0]!);
        if (Math.abs(cross) < 1e-7) continue;
        const s = Math.sign(cross);
        if (sign === 0) sign = s;
        else if (s !== sign) return false;
    }
    return true;
}

describe("Order2Voronoi", () => {
    it("labels sample points with their two nearest sites", () => {
        const sites = (mod.defaultInput as { sites: Pt[] }).sites;
        const frames = collect();
        const last = frames[frames.length - 1];
        const pairs = last?.meta.pairs as number[][];
        const polygons = last?.meta.polygons as number[][][];
        let checked = 0;
        for (let x = -25; x <= 155; x += 10) {
            for (let y = -25; y <= 155; y += 10) {
                const ranked = sites
                    .map((site, index) => ({
                        index,
                        distance: Math.hypot(site[0] - x, site[1] - y),
                    }))
                    .sort((a, b) => a.distance - b.distance);
                const first = ranked[0];
                const second = ranked[1];
                if (!first || !second) continue;
                if (second.distance - first.distance < 1e-9) continue;
                const pair: Pt = [
                    Math.min(first.index, second.index),
                    Math.max(first.index, second.index),
                ];
                const cell = pairs.findIndex(
                    (entry) => entry[0] === pair[0] && entry[1] === pair[1],
                );
                expect(cell).toBeGreaterThanOrEqual(0);
                expect(inside(polygons[cell] ?? [], [x, y])).toBe(true);
                checked += 1;
            }
        }
        expect(checked).toBeGreaterThan(100);
    });

    it("keeps cell interiors disjoint", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const polygons = last?.meta.polygons as number[][][];
        for (let x = -20; x <= 150; x += 13) {
            for (let y = -20; y <= 150; y += 13) {
                const hits = polygons.filter((poly) => inside(poly, [x, y])).length;
                expect(hits).toBeLessThanOrEqual(1);
            }
        }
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
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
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
