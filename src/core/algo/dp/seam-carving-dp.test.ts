/**
 * seam-carving-dp.test.ts - Property and shape tests for seam carving.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./seam-carving-dp";

function collect(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

function energyOf(pixels: number[][]): number[][] {
    const height = pixels.length;
    const width = pixels[0]?.length ?? 0;
    const out: number[][] = [];
    for (let r = 0; r < height; r += 1) {
        const row = pixels[r] ?? [];
        const energyRow: number[] = [];
        for (let c = 0; c < width; c += 1) {
            const center = row[c] ?? 0;
            const left = row[c - 1] ?? center;
            const right = row[c + 1] ?? center;
            const up = pixels[r - 1]?.[c] ?? center;
            const down = pixels[r + 1]?.[c] ?? center;
            energyRow.push(Math.abs(left - right) + Math.abs(up - down));
        }
        out.push(energyRow);
    }
    return out;
}

function bruteForceSeam(energy: number[][]): number {
    const height = energy.length;
    const width = energy[0]?.length ?? 0;
    const walk = (r: number, c: number): number => {
        const here = energy[r]?.[c] ?? 0;
        if (r === height - 1) return here;
        let best = Number.POSITIVE_INFINITY;
        for (let d = -1; d <= 1; d += 1) {
            const next = c + d;
            if (next >= 0 && next < width) best = Math.min(best, walk(r + 1, next));
        }
        return here + best;
    };
    let answer = Number.POSITIVE_INFINITY;
    for (let c = 0; c < width; c += 1) answer = Math.min(answer, walk(0, c));
    return answer;
}

describe("SeamCarvingDp", () => {
    it("matches brute-force seam enumeration", () => {
        const image = (mod.defaultInput as { image: number[][] }).image;
        const expected = bruteForceSeam(energyOf(image));
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.minEnergy).toBe(expected);
    });

    it("returns a valid connected seam whose energy matches the reported cost", () => {
        const image = (mod.defaultInput as { image: number[][] }).image;
        const energy = energyOf(image);
        const frames = collect();
        const last = frames[frames.length - 1];
        const seam = last?.meta.seam as number[];
        expect(seam).toHaveLength(image.length);
        let total = 0;
        seam.forEach((col, row) => {
            if (row > 0) expect(Math.abs(col - (seam[row - 1] ?? col))).toBeLessThanOrEqual(1);
            total += energy[row]?.[col] ?? 0;
        });
        expect(total).toBe(last?.meta.minEnergy);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        const codeLines = mod.pseudocode ?? [];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.meta).toBeTypeOf("object");
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
            expect(frame.entities.length).toBeGreaterThan(0);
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
