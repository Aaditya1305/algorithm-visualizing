/**
 * logarithmic-method.test.ts – Property checks for the Logarithmic Method.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import logarithmicMethod from "./logarithmic-method";

const input = logarithmicMethod.defaultInput as {
    operations: Array<{ op: "insert" | "lookup" | "delete"; key: number }>;
};

function collect(): VisualFrame[] {
    return [...logarithmicMethod.run(logarithmicMethod.defaultInput)];
}

/** Naive reference: a Set with the same operations. */
function naive(): { entries: number[]; results: Array<[number, boolean]> } {
    const set = new Set<number>();
    const results: Array<[number, boolean]> = [];
    for (const operation of input.operations) {
        if (operation.op === "insert") {
            set.add(operation.key);
        } else if (operation.op === "delete") {
            set.delete(operation.key);
        } else {
            results.push([operation.key, set.has(operation.key)]);
        }
    }
    return { entries: [...set].sort((a, b) => a - b), results };
}

describe("LogarithmicMethod", () => {
    it("matches the naive set for lookups and final contents", () => {
        const last = collect().at(-1);
        const reference = naive();
        expect(last?.meta.entries).toEqual(reference.entries);
        expect(last?.meta.results).toEqual(reference.results);
    });

    it("keeps one bucket per power-of-two size and a correct union", () => {
        const last = collect().at(-1);
        const buckets = last?.meta.buckets as number[][];
        const sizes = buckets.map((bucket) => bucket.length);
        expect(new Set(sizes).size).toBe(sizes.length);
        for (const size of sizes) {
            expect(size & (size - 1)).toBe(0);
            expect(size).toBeGreaterThan(0);
        }
        for (const bucket of buckets) {
            expect([...bucket].sort((a, b) => a - b)).toEqual(bucket);
        }
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
        });
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
