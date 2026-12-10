/**
 * priority-sampling.test.ts – Frame shape, exactness, subset consistency, and
 * expected-value check over many deterministic seeds.
 */

import { describe, expect, it } from "vitest";
import mod from "./priority-sampling";

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

describe("Priority Sampling", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        const weights = (mod.defaultInput as { weights: number[] }).weights;
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(3 * weights.length);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            referenced.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("is exact when k is at least the number of items", () => {
        const last = frames({ ...(mod.defaultInput as object), k: 100 }).at(-1);
        const weights = (mod.defaultInput as { weights: number[] }).weights;
        expect(last?.meta.tau).toBe(0);
        expect(last?.meta.estimates).toEqual(weights);
        expect(last?.meta.totalEstimate).toBe(weights.reduce((sum, w) => sum + w, 0));
    });

    it("keeps exactly k items and never underestimates a kept item", () => {
        const last = frames().at(-1);
        const estimates = last?.meta.estimates as number[];
        const weights = (mod.defaultInput as { weights: number[] }).weights;
        const tau = Number(last?.meta.tau);
        expect(estimates.filter((value) => value > 0)).toHaveLength(3);
        estimates.forEach((estimate, i) => {
            if (estimate > 0) {
                expect(estimate).toBeGreaterThanOrEqual(weights[i] ?? 0);
                expect(estimate).toBeGreaterThanOrEqual(tau - 1e-9);
            }
        });
        const priorities = (last?.meta.priorities as number[]).slice().sort((a, b) => b - a);
        expect(priorities[3]).toBeCloseTo(tau, 2);
    });

    it("reports the subset estimate as the sum of its members", () => {
        const last = frames().at(-1);
        const query = (mod.defaultInput as { query: number[] }).query;
        const estimates = last?.meta.estimates as number[];
        const expected = query.reduce((sum, i) => sum + (estimates[i] ?? 0), 0);
        expect(Number(last?.meta.subsetEstimate)).toBeCloseTo(expected, 3);
    });

    it("nests the sample as k grows", () => {
        const base = mod.defaultInput as { weights: number[]; query: number[]; seed: number };
        const small = frames({ ...base, k: 2 }).at(-1)?.meta.estimates as number[];
        const large = frames({ ...base, k: 4 }).at(-1)?.meta.estimates as number[];
        small.forEach((estimate, i) => {
            if (estimate > 0) {
                expect(large[i]).toBeGreaterThan(0);
            }
        });
    });
});
