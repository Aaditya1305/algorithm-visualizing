/**
 * map-elites.test.ts – Archive property tests.
 *
 * The oracle enumerates all 2^6 genomes and computes the best fitness for
 * every behavior cell. Each occupied archive cell must match that maximum,
 * because any genome in cell (r, c) has exactly r + c ones.
 */

import { describe, expect, it } from "vitest";
import mapElites from "./map-elites";

function drain(input: unknown) {
    return [...mapElites.run(input)];
}

function lastMeta(frames: ReturnType<typeof drain>) {
    return frames.at(-1)?.meta ?? {};
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

const SIDE = 4;
const BITS = 6;

function oracle(): number[] {
    const best = new Array(SIDE * SIDE).fill(-1);
    for (let genome = 0; genome < 1 << BITS; genome += 1) {
        let low = 0;
        let high = 0;
        let fitness = 0;
        for (let bit = 0; bit < BITS; bit += 1) {
            const on = (genome >> bit) & 1;
            fitness += on;
            if (bit < BITS / 2) {
                low += on;
            } else {
                high += on;
            }
        }
        const cell = low * SIDE + high;
        best[cell] = Math.max(best[cell], fitness);
    }
    return best;
}

describe("MapElites", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(mapElites.defaultInput);
        const pseudo = mapElites.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain({ iterations: 40, seed: 3 });
        const second = drain({ iterations: 40, seed: 3 });
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("keeps every occupied cell at the true optimum for its behavior", () => {
        const best = oracle();
        const archive = lastMeta(drain(mapElites.defaultInput)).archive as number[];

        expect(archive.length).toBe(SIDE * SIDE);
        let occupied = 0;
        archive.forEach((fitness, cell) => {
            if (fitness >= 0) {
                occupied += 1;
                expect(fitness).toBe(best[cell]);
            } else {
                expect(best[cell]).toBeGreaterThanOrEqual(0);
            }
        });

        expect(occupied).toBeGreaterThan(1);
    });

    it("never lowers a cell across evaluations", () => {
        const frames = drain({ iterations: 50, seed: 11 });
        let previous = new Array(SIDE * SIDE).fill(-1);
        for (const frame of frames) {
            const archive = frame.meta.archive as number[];
            archive.forEach((fitness, cell) => {
                expect(fitness).toBeGreaterThanOrEqual(previous[cell] as number);
            });
            previous = archive;
        }
    });
});
