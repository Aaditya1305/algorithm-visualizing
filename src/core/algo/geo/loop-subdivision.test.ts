/**
 * loop-subdivision.test.ts - Structural mesh invariants, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./loop-subdivision";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Loop Subdivision", () => {
    it("preserves topology while quadrupling faces", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.faces).toBe(16);
        expect(last?.meta.edges).toBe(24);
        expect(last?.meta.vertices).toBe(10);
        expect(last?.meta.euler).toBe(2);
    });

    it("keeps every new point inside the old bounding box and every edge valid", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        if (!last) throw new Error("no frames");
        const xs = last.entities.map((e) => e.x);
        const ys = last.entities.map((e) => e.y);
        expect(xs.every((v) => Number.isFinite(v))).toBe(true);
        expect(ys.every((v) => Number.isFinite(v))).toBe(true);
        // The default tetrahedron fits in this box; affine combinations cannot escape it.
        expect(Math.min(...xs)).toBeGreaterThanOrEqual(20 - 1e-9);
        expect(Math.max(...xs)).toBeLessThanOrEqual(170 + 1e-9);
        expect(Math.min(...ys)).toBeGreaterThanOrEqual(30 - 1e-9);
        expect(Math.max(...ys)).toBeLessThanOrEqual(140 + 1e-9);

        const ids = new Set(last.entities.map((e) => e.id));
        for (const edge of last.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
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
