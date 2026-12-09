/**
 * catmull-clark-subdivision.test.ts - Topology invariants and shape tests.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./catmull-clark-subdivision";

interface QuadMesh {
    points: Array<[number, number]>;
    faces: number[][];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function edgeCount(mesh: QuadMesh): number {
    const edges = new Set<string>();
    for (const face of mesh.faces) {
        for (let k = 0; k < face.length; k += 1) {
            const a = face[k] ?? 0;
            const b = face[(k + 1) % face.length] ?? 0;
            edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
        }
    }
    return edges.size;
}

describe("CatmullClarkSubdivision", () => {
    it("produces the expected vertex, edge, and face counts", () => {
        const input = mod.defaultInput as QuadMesh;
        const vertices = input.points.length;
        const edges = edgeCount(input);
        const faces = input.faces.length;
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.vertices).toBe(vertices + edges + faces);
        expect(last?.meta.faces).toBe(4 * faces);
        expect(last?.meta.edges).toBe(2 * edges + 4 * faces);
    });

    it("preserves the Euler characteristic", () => {
        const input = mod.defaultInput as QuadMesh;
        const initial = input.points.length - edgeCount(input) + input.faces.length;
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.euler).toBe(initial);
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
