/**
 * scanline-polygon-fill.test.ts – Per-pixel point-in-polygon cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./scanline-polygon-fill";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function inside(polygon: Pt[], px: number, py: number): boolean {
    let result = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
        const [xi, yi] = polygon[i] as Pt;
        const [xj, yj] = polygon[j] as Pt;
        if ((yi > py) !== (yj > py)) {
            const x = xj + ((py - yj) * (xi - xj)) / (yi - yj);
            if (px < x) {
                result = !result;
            }
        }
    }
    return result;
}

function distanceToEdge(polygon: Pt[], px: number, py: number): number {
    let best = Infinity;
    for (let i = 0; i < polygon.length; i += 1) {
        const [ax, ay] = polygon[i] as Pt;
        const [bx, by] = polygon[(i + 1) % polygon.length] as Pt;
        const dx = bx - ax;
        const dy = by - ay;
        const lengthSq = dx * dx + dy * dy;
        const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
        const cx = ax + t * dx;
        const cy = ay + t * dy;
        best = Math.min(best, Math.hypot(px - cx, py - cy));
    }
    return best;
}

function crossCheck(polygon: Pt[]): { mismatches: number; filled: number } {
    const frames = collect({ vertices: polygon });
    const last = frames[frames.length - 1]!;
    const filledIds = new Set(
        last.entities.filter((entity) => entity.state === "sorted").map((entity) => entity.id),
    );

    const xs = polygon.map((p) => p[0]);
    const ys = polygon.map((p) => p[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const cols = Math.max(1, Math.ceil(Math.max(...xs) - minX));
    const rows = Math.max(1, Math.ceil(Math.max(...ys) - minY));

    let mismatches = 0;
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const px = minX + col + 0.5;
            const py = minY + row + 0.5;
            if (distanceToEdge(polygon, px, py) < 1e-9) {
                continue; // Boundary pixels are ambiguous by convention.
            }
            const expected = inside(polygon, px, py);
            const actual = filledIds.has(`cell-${row}-${col}`);
            if (expected !== actual) {
                mismatches += 1;
            }
        }
    }
    return { mismatches, filled: filledIds.size };
}

describe("ScanlinePolygonFill", () => {
    it("matches the point-in-polygon test at every pixel center", () => {
        const cases: Pt[][] = [
            [
                [2, 2],
                [8, 2],
                [8, 5],
                [5, 5],
                [5, 8],
                [2, 8],
            ],
            [
                [0, 0],
                [5, 0],
                [5, 5],
                [0, 5],
            ],
            [
                [1, 1],
                [7, 1],
                [4, 6],
            ],
            [
                [0, 0],
                [8, 0],
                [8, 8],
                [4, 3],
                [0, 8],
            ],
        ];
        for (const polygon of cases) {
            expect(crossCheck(polygon).mismatches).toBe(0);
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["area"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
