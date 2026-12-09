/**
 * mandelbrot-escape-time.test.ts - Independent escape-time oracle, bounded
 * region, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./mandelbrot-escape-time";

interface Params {
    width: number;
    height: number;
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    maxIterations: number;
}

const params = mod.defaultInput as Params;

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent escape-time oracle, written without the module's helpers. */
function oracle(cx: number, cy: number, limit: number): { count: number; escaped: boolean } {
    let x = 0;
    let y = 0;
    let count = 0;
    while (x * x + y * y <= 4 && count < limit) {
        const nx = x * x - y * y + cx;
        y = 2 * x * y + cy;
        x = nx;
        count += 1;
    }
    return { count, escaped: x * x + y * y > 4 };
}

function planePoint(row: number, col: number): [number, number] {
    const x = params.xMin + ((col + 0.5) * (params.xMax - params.xMin)) / params.width;
    const y = params.yMax - ((row + 0.5) * (params.yMax - params.yMin)) / params.height;
    return [x, y];
}

describe("MandelbrotEscapeTime", () => {
    it("matches the independent escape-time oracle on every pixel", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        const counts = final.meta["counts"] as number[][];
        const escaped = final.meta["escaped"] as boolean[][];
        expect(counts).toHaveLength(params.height);
        let inside = 0;
        for (let row = 0; row < params.height; row += 1) {
            expect(counts[row]).toHaveLength(params.width);
            for (let col = 0; col < params.width; col += 1) {
                const [cx, cy] = planePoint(row, col);
                const expected = oracle(cx, cy, params.maxIterations);
                expect(counts[row]![col]).toBe(expected.count);
                expect(escaped[row]![col]).toBe(expected.escaped);
                if (!expected.escaped) {
                    inside += 1;
                    expect(counts[row]![col]).toBe(params.maxIterations);
                }
            }
        }
        expect(inside).toBe(Number(final.meta["inside"]));
        expect(inside).toBeGreaterThan(0);
        expect(inside).toBeLessThan(params.width * params.height);
    });

    it("emits well-formed grid frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(params.width * params.height);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                const row = Number(entity.metadata["row"]);
                const col = Number(entity.metadata["col"]);
                expect(row).toBeGreaterThanOrEqual(0);
                expect(row).toBeLessThan(params.height);
                expect(col).toBeGreaterThanOrEqual(0);
                expect(col).toBeLessThan(params.width);
            }
            expect(frame.edges).toHaveLength(0);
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
