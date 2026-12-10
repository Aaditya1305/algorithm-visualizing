import { describe, expect, it } from "vitest";
import mod from "./hyperbolic-random-graph";

interface Edge {
    id: string;
    sourceId: string;
    targetId: string;
}

interface Frame {
    meta: Record<string, unknown>;
    entities: Array<{ id: string; label: string; state: string }>;
    edges: Edge[];
    layout: string;
    codeLineNumber?: number;
}

function frames(input: unknown): Frame[] {
    return [...mod.run(input)] as Frame[];
}

function finalFrame(input: unknown): Frame {
    const all = frames(input);
    return all[all.length - 1];
}

function distance(r1: number, a1: number, r2: number, a2: number): number {
    const c = Math.cosh(r1) * Math.cosh(r2) - Math.sinh(r1) * Math.sinh(r2) * Math.cos(a1 - a2);
    return Math.acosh(Math.max(1, c));
}

describe("Hyperbolic Random Graph", () => {
    it("emits graph frames with in-range code lines and terminates", () => {
        const all = frames(mod.defaultInput);
        expect(all.length).toBeGreaterThan(0);
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan((mod.pseudocode ?? []).length);
        }
    });

    it("keeps every sampled point inside the disk radius", () => {
        const last = finalFrame(mod.defaultInput);
        const R = Number(last.meta.radius);
        const radii = last.meta.radii as number[];
        const angles = last.meta.angles as number[];
        expect(radii.length).toBe(8);
        expect(angles.length).toBe(8);
        for (const r of radii) {
            expect(r).toBeGreaterThanOrEqual(0);
            expect(r).toBeLessThanOrEqual(R + 1e-12);
        }
    });

    it("connects exactly the pairs whose hyperbolic distance is at most R", () => {
        const last = finalFrame(mod.defaultInput);
        const R = Number(last.meta.radius);
        const radii = last.meta.radii as number[];
        const angles = last.meta.angles as number[];
        const expected = new Set<string>();
        for (let i = 0; i < radii.length; i++) {
            for (let j = i + 1; j < radii.length; j++) {
                if (distance(radii[i], angles[i], radii[j], angles[j]) <= R) {
                    expected.add(`${i}-${j}`);
                }
            }
        }
        const index = new Map(last.entities.map((e, i) => [e.id, i]));
        const actual = new Set(
            last.edges.map((e) => {
                const a = index.get(e.sourceId) as number;
                const b = index.get(e.targetId) as number;
                return a < b ? `${a}-${b}` : `${b}-${a}`;
            }),
        );
        expect(actual).toEqual(expected);
    });

    it("produces valid, unique, undirected edges", () => {
        const last = finalFrame(mod.defaultInput);
        const ids = new Set(last.entities.map((e) => e.id));
        expect(new Set(last.edges.map((e) => e.id)).size).toBe(last.edges.length);
        for (const edge of last.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
    });

    it("is deterministic for a fixed seed", () => {
        const first = finalFrame(mod.defaultInput);
        const second = finalFrame(mod.defaultInput);
        expect(first.meta.radii).toEqual(second.meta.radii);
        expect(first.meta.angles).toEqual(second.meta.angles);
        expect(first.edges.map((e) => e.id)).toEqual(second.edges.map((e) => e.id));
    });
});
