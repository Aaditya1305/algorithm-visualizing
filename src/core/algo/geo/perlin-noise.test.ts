/**
 * perlin-noise.test.ts - Analytic properties, field cross-check, frame shape,
 * termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod, { perlin2 } from "./perlin-noise";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Perlin Noise", () => {
    it("is zero on the lattice and stays inside the unit range", () => {
        for (let i = -3; i <= 3; i += 1) {
            for (let j = -3; j <= 3; j += 1) {
                expect(Math.abs(perlin2(i, j, 11))).toBeLessThan(1e-12);
            }
        }
        for (let k = 0; k < 400; k += 1) {
            const x = (k * 0.137) % 17;
            const y = (k * 0.271) % 13;
            expect(Math.abs(perlin2(x, y, 5))).toBeLessThanOrEqual(1.0000001);
        }
    });

    it("is deterministic and continuous", () => {
        expect(perlin2(1.3, 2.7, 9)).toBe(perlin2(1.3, 2.7, 9));
        for (let k = 0; k < 50; k += 1) {
            const x = k * 0.17;
            const y = k * 0.11;
            const a = perlin2(x, y, 3);
            const b = perlin2(x + 1e-4, y, 3);
            expect(Math.abs(a - b)).toBeLessThan(1e-2);
        }
    });

    it("reports the same field it visualizes", () => {
        const frames = collect({ cells: 4, seed: 2 });
        const last = frames[frames.length - 1];
        const field = last?.meta.field as number[][];
        field.forEach((row, j) => {
            row.forEach((value, i) => {
                expect(value).toBeCloseTo(perlin2(i + 0.5, j + 0.5, 2), 5);
            });
        });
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
