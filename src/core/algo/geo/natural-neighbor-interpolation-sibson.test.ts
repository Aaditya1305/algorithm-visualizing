/**
 * natural-neighbor-interpolation-sibson.test.ts - Independent grid-estimated
 * weights, convexity of the weights, linear precision, exact interpolation,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./natural-neighbor-interpolation-sibson";

type Pt = [number, number];

const input = mod.defaultInput as { sites: Pt[]; values: number[]; query: Pt };

function collect(value: unknown) {
    return [...mod.run(value)];
}

function finalMeta(frames: ReturnType<typeof collect>) {
    return frames[frames.length - 1]!.meta;
}

/**
 * Independent estimate of the Sibson weights: sample a fine grid and count,
 * for points whose nearest of (sites + q) is q, which site is second nearest.
 */
function gridWeights(sites: Pt[], query: Pt, samples = 500): number[] {
    const xs = [...sites.map((site) => site[0]), query[0]];
    const ys = [...sites.map((site) => site[1]), query[1]];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const pad = 3 * span;
    const loX = minX - pad;
    const loY = minY - pad;
    const sizeX = maxX - minX + 2 * pad;
    const sizeY = maxY - minY + 2 * pad;

    const counts = sites.map(() => 0);
    for (let r = 0; r < samples; r += 1) {
        for (let c = 0; c < samples; c += 1) {
            const x = loX + ((c + 0.5) * sizeX) / samples;
            const y = loY + ((r + 0.5) * sizeY) / samples;
            const dq = Math.hypot(x - query[0], y - query[1]);
            const distances = sites.map((site) => Math.hypot(x - site[0], y - site[1]));
            const nearestSite = distances.reduce((best, value, index) => (value < distances[best]! ? index : best), 0);
            if (dq < distances[nearestSite]!) {
                counts[nearestSite] = (counts[nearestSite] ?? 0) + 1;
            }
        }
    }
    const total = counts.reduce((sum, value) => sum + value, 0) || 1;
    return counts.map((value) => value / total);
}

describe("NaturalNeighborInterpolationSibson", () => {
    it("matches an independent grid estimate of the weights", () => {
        const frames = collect(input);
        const weights = finalMeta(frames)["weightsFinal"] as number[];
        const estimated = gridWeights(input.sites, input.query);
        expect(weights).toHaveLength(input.sites.length);
        let sum = 0;
        for (let i = 0; i < weights.length; i += 1) {
            expect(weights[i]).toBeGreaterThanOrEqual(0);
            expect(weights[i]!).toBeCloseTo(estimated[i]!, 2);
            sum += weights[i]!;
        }
        expect(sum).toBeCloseTo(1, 9);
    });

    it("reproduces linear data exactly", () => {
        const values = input.sites.map((site) => 2 * site[0] - 3 * site[1] + 5);
        const frames = collect({ ...input, values });
        const result = Number(finalMeta(frames)["answer"]);
        const expected = 2 * input.query[0] - 3 * input.query[1] + 5;
        expect(result).toBeCloseTo(expected, 6);
    });

    it("interpolates the data at a site", () => {
        const frames = collect({ ...input, query: input.sites[2] });
        const weights = finalMeta(frames)["weightsFinal"] as number[];
        expect(weights[2]).toBeCloseTo(1, 6);
        expect(Number(finalMeta(frames)["answer"])).toBeCloseTo(input.values[2]!, 6);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(input);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities).toHaveLength(input.sites.length + 1);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect(input);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(input)).toEqual(frames);
    });
});
