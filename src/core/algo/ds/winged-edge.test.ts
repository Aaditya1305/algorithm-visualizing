/**
 * winged-edge.test.ts - Independent mesh-count reference, winged table
 * consistency, frame shape checks, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./winged-edge";
import type { VisualFrame } from "@/types";

type Face = number[];

function reference(vertices: number, faces: Face[]): { edges: number; euler: number } {
    const pairs = new Set<string>();
    for (const face of faces) {
        for (let t = 0; t < face.length; t += 1) {
            const u = face[t] ?? 0;
            const v = face[(t + 1) % face.length] ?? 0;
            pairs.add(`${Math.min(u, v)},${Math.max(u, v)}`);
        }
    }
    return { edges: pairs.size, euler: vertices - pairs.size + faces.length };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(edge.directed).toBe(false);
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

interface TableRow {
    id: number;
    a: number;
    b: number;
    lf: number;
    rf: number;
    lp: number;
    ln: number;
    rp: number;
    rn: number;
}

function checkTable(table: TableRow[]): void {
    for (const row of table) {
        if (row.ln >= 0) {
            const next = table.find((t) => t.id === row.ln);
            expect(next && (next.a === row.b || next.b === row.b)).toBe(true);
        }
        if (row.lp >= 0) {
            const prev = table.find((t) => t.id === row.lp);
            expect(prev && (prev.a === row.a || prev.b === row.a)).toBe(true);
        }
        if (row.rn >= 0) {
            const next = table.find((t) => t.id === row.rn);
            expect(next && (next.a === row.a || next.b === row.a)).toBe(true);
        }
        if (row.rp >= 0) {
            const prev = table.find((t) => t.id === row.rp);
            expect(prev && (prev.a === row.b || prev.b === row.b)).toBe(true);
        }
        if (row.lf >= 0) expect(row.ln >= 0 && row.lp >= 0).toBe(true);
        if (row.rf >= 0) expect(row.rn >= 0 && row.rp >= 0).toBe(true);
    }
}

describe("Winged-Edge Mesh", () => {
    it("matches a naive mesh count and recovers the first face loop", () => {
        const input = mod.defaultInput as { vertices: Array<[number, number]>; faces: Face[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const last = frames[frames.length - 1]?.meta;
        const want = reference(input.vertices.length, input.faces);
        expect(last?.["edges"]).toBe(want.edges);
        expect(last?.["euler"]).toBe(want.euler);
        const loopFrame = frames.find((f) => f.meta["face"] === 0 && Array.isArray(f.meta["faceLoop"]));
        expect(loopFrame?.meta["faceLoop"]).toEqual(input.faces[0]);
        checkTable(last?.["table"] as unknown as TableRow[]);
    });

    it("handles a single triangle and a closed tetrahedron", () => {
        const cases = [
            { vertices: [[0, 0], [1, 0], [0, 1]] as Array<[number, number]>, faces: [[0, 1, 2]] },
            {
                vertices: [[0, 0], [1, 0], [0, 1], [1, 1]] as Array<[number, number]>,
                faces: [[0, 1, 2], [0, 3, 1], [1, 3, 2], [2, 3, 0]],
            },
        ];
        for (const c of cases) {
            const frames = [...mod.run(c)];
            checkFrames(frames);
            const last = frames[frames.length - 1]?.meta;
            const want = reference(c.vertices.length, c.faces);
            expect(last?.["edges"]).toBe(want.edges);
            expect(last?.["euler"]).toBe(want.euler);
            checkTable(last?.["table"] as unknown as TableRow[]);
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
