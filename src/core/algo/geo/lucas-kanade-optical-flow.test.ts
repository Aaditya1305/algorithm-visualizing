/**
 * lucas-kanade-optical-flow.test.ts - Brute-force block matching, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./lucas-kanade-optical-flow";

type Image = number[][];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Exhaustive integer block matching over the same window. */
function bestShift(
    imageI: Image,
    imageJ: Image,
    cx: number,
    cy: number,
    radius: number,
): [number, number] {
    const at = (img: Image, y: number, x: number): number => img[y]?.[x] ?? 0;
    let best: [number, number] = [0, 0];
    let bestCost = Infinity;
    for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
            let cost = 0;
            for (let y = cy - radius; y <= cy + radius; y += 1) {
                for (let x = cx - radius; x <= cx + radius; x += 1) {
                    const diff = at(imageI, y, x) - at(imageJ, y + dy, x + dx);
                    cost += diff * diff;
                }
            }
            if (cost < bestCost) {
                bestCost = cost;
                best = [dx, dy];
            }
        }
    }
    return best;
}

describe("Lucas-Kanade Optical Flow", () => {
    it("recovers the shift that exhaustive block matching prefers", () => {
        const cases: Array<[number, number]> = [
            [1, 0],
            [0, 1],
            [-1, 0],
            [0, -1],
        ];
        // Build shifted pairs through the module's own default image.
        const base = collect();
        const first = base[0];
        expect(first).toBeDefined();
        for (const [dx, dy] of cases) {
            const size = 7;
            const image = Array.from({ length: size }, (_, y) =>
                Array.from({ length: size }, (_, x) => {
                    const r2 = (x - 3) ** 2 + (y - 3) ** 2;
                    return Math.exp(-r2 / (2 * 1.5 * 1.5));
                }),
            );
            const shifted = Array.from({ length: size }, (_, y) =>
                Array.from({ length: size }, (_, x) => image[y - dy]?.[x - dx] ?? 0),
            );
            const frames = collect({ imageI: image, imageJ: shifted, center: [3, 3], radius: 2 });
            const last = frames[frames.length - 1];
            const u = last?.meta.u as number;
            const v = last?.meta.v as number;
            const [bx, by] = bestShift(image, shifted, 3, 2, 2);
            expect(Math.abs(u - bx)).toBeLessThanOrEqual(0.5);
            expect(Math.abs(v - by)).toBeLessThanOrEqual(0.5);
        }
    });

    it("reports zero flow for identical images", () => {
        const image = Array.from({ length: 7 }, (_, y) =>
            Array.from({ length: 7 }, (_, x) => ((x * 3 + y * 5) % 7) / 7),
        );
        const frames = collect({ imageI: image, imageJ: image, center: [3, 3], radius: 2 });
        const last = frames[frames.length - 1];
        expect(last?.meta.u).toBeCloseTo(0, 9);
        expect(last?.meta.v).toBeCloseTo(0, 9);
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
