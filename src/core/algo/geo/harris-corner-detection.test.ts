/**
 * harris-corner-detection.test.ts – Independent response recomputation,
 * non-maximum cross-check, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./harris-corner-detection";

type Image = number[][];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

/** Harris response computed from scratch with explicit window loops. */
function referenceResponse(image: Image, k: number): number[][] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const at = (r: number, c: number): number =>
        image[clamp(r, 0, rows - 1)]?.[clamp(c, 0, cols - 1)] ?? 0;
    const grad = (r: number, c: number): [number, number] => [
        (at(r, c + 1) - at(r, c - 1)) / 2,
        (at(r + 1, c) - at(r - 1, c)) / 2,
    ];

    const response = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    for (let r = 1; r + 1 < rows; r += 1) {
        for (let c = 1; c + 1 < cols; c += 1) {
            let sxx = 0;
            let syy = 0;
            let sxy = 0;
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    const [gx, gy] = grad(r + dr, c + dc);
                    sxx += gx * gx;
                    syy += gy * gy;
                    sxy += gx * gy;
                }
            }
            response[r]![c] = sxx * syy - sxy * sxy - k * (sxx + syy) ** 2;
        }
    }
    return response;
}

/** Independent non-maximum suppression over the response map. */
function referenceCorners(response: number[][], threshold: number): string[] {
    const rows = response.length;
    const cols = response[0]?.length ?? 0;
    const corners: string[] = [];
    for (let r = 1; r + 1 < rows; r += 1) {
        for (let c = 1; c + 1 < cols; c += 1) {
            const value = response[r]?.[c] ?? 0;
            if (value <= threshold || value <= 0) {
                continue;
            }
            let isMaximum = true;
            for (let dr = -1; dr <= 1 && isMaximum; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    if (dr === 0 && dc === 0) {
                        continue;
                    }
                    if ((response[r + dr]?.[c + dc] ?? 0) >= value) {
                        isMaximum = false;
                        break;
                    }
                }
            }
            if (isMaximum) {
                corners.push(`cell-${r}-${c}`);
            }
        }
    }
    return corners;
}

function lastFrame(image: Image, k: number, threshold: number) {
    const frames = collect({ image, k, threshold });
    return frames[frames.length - 1]!;
}

describe("HarrisCornerDetection", () => {
    const image: Image = [
        [0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0],
        [0, 0, 9, 9, 9, 0, 0],
        [0, 0, 9, 9, 9, 0, 0],
        [0, 0, 9, 9, 9, 0, 0],
        [0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0],
    ];

    it("matches an independent response computation", () => {
        const k = 0.05;
        const final = lastFrame(image, k, 0);
        const expected = referenceResponse(image, k);
        for (const entity of final.entities) {
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            expect(Number(entity.metadata["response"])).toBeCloseTo(expected[row]?.[col] ?? 0, 9);
        }
    });

    it("matches an independent non-maximum suppression", () => {
        const k = 0.04;
        const threshold = 0;
        const final = lastFrame(image, k, threshold);
        const found = final.entities
            .filter((entity) => entity.state === "sorted")
            .map((entity) => entity.id)
            .sort();
        const expected = referenceCorners(referenceResponse(image, k), threshold).sort();
        expect(found).toEqual(expected);
    });

    it("keeps only positive local maxima as corners", () => {
        const final = lastFrame(image, 0.05, 0);
        const responseAt = new Map(
            final.entities.map((entity) => [entity.id, Number(entity.metadata["response"])]),
        );
        const corners = final.entities.filter((entity) => entity.state === "sorted");
        expect(corners.length).toBeGreaterThan(0);
        for (const corner of corners) {
            const row = Number(corner.metadata["row"]);
            const col = Number(corner.metadata["col"]);
            const value = responseAt.get(corner.id) as number;
            expect(value).toBeGreaterThan(0);
            for (let dr = -1; dr <= 1; dr += 1) {
                for (let dc = -1; dc <= 1; dc += 1) {
                    if (dr === 0 && dc === 0) {
                        continue;
                    }
                    expect(value).toBeGreaterThan(responseAt.get(`cell-${row + dr}-${col + dc}`) ?? 0);
                }
            }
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
        expect(frames[frames.length - 1]?.meta["answer"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
