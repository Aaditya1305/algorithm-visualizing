/**
 * skew-binomial-heap.test.ts – Property checks for Skew Binomial Heap.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import skewBinomialHeap from "./skew-binomial-heap";

const input = skewBinomialHeap.defaultInput as { values: number[]; extract: number };

function collect(): VisualFrame[] {
    return [...skewBinomialHeap.run(skewBinomialHeap.defaultInput)];
}

describe("SkewBinomialHeap", () => {
    it("extracts the smallest keys in order like a sorted reference", () => {
        const sorted = [...input.values].sort((a, b) => a - b);
        const last = collect().at(-1);
        expect(last?.meta.extracted).toEqual(sorted.slice(0, input.extract));
        expect(last?.meta.size).toBe(input.values.length - input.extract);
        expect(last?.meta.min).toBe(sorted[input.extract] ?? -1);
    });

    it("keeps every tree heap-ordered", () => {
        for (const frame of collect()) {
            const key = new Map(frame.entities.map((entity) => [entity.id, Number(entity.label)]));
            for (const edge of frame.edges) {
                const parent = key.get(edge.sourceId);
                const child = key.get(edge.targetId);
                expect(parent).toBeDefined();
                expect(child).toBeDefined();
                expect(parent ?? 0).toBeLessThanOrEqual(child ?? 0);
            }
        }
    });

    it("keeps forest ranks sorted and non-decreasing", () => {
        for (const frame of collect()) {
            const ranks = frame.meta.ranks as number[];
            expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
            const size = frame.meta.size as number;
            if (size > 0) {
                expect(frame.entities.length).toBe(size);
            }
        }
    });

    it("emits well-formed frames", () => {
        collect().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
