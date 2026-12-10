/**
 * theta-sketch.test.ts – Frame shape, determinism, and estimator properties.
 */

import { describe, expect, it } from "vitest";
import mod from "./theta-sketch";

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

describe("Theta Sketch", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(0);
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("array");
            expect(frame.entities.length).toBeGreaterThan(0);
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

    it("is exact when k exceeds the number of distinct items", () => {
        const last = frames({ stream: ["a", "b", "c", "a"], k: 10 }).at(-1);
        expect(last?.meta.estimate).toBe(3);
        expect(last?.meta.theta).toBe(1);
    });

    it("estimates within a factor of two and respects set-operation ordering", () => {
        const last = frames().at(-1);
        const a = Number(last?.meta.estimateA);
        const b = Number(last?.meta.estimateB);
        const union = Number(last?.meta.unionEstimate);
        const intersection = Number(last?.meta.intersectionEstimate);
        expect(a).toBeGreaterThan(Number(last?.meta.distinctA) / 2);
        expect(a).toBeLessThan(Number(last?.meta.distinctA) * 2);
        expect(union).toBeGreaterThanOrEqual(Math.max(a, b) - 1e-9);
        expect(intersection).toBeLessThanOrEqual(Math.min(a, b) + 1e-9);
        expect(intersection).toBeGreaterThanOrEqual(0);
    });
});
