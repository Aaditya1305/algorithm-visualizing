/**
 * quickheap.test.ts – Property checks for the Quickheap.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./quickheap";

type QuickOp = { op: "insert"; value: number } | { op: "extractMin" };

const input = mod.defaultInput as { ops: QuickOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

/** Naive reference: a multiset replayed one operation at a time. */
function reference(ops: QuickOp[]): { extracted: number[]; remaining: number[] } {
    const bag: number[] = [];
    const extracted: number[] = [];
    for (const operation of ops) {
        if (operation.op === "insert") {
            bag.push(operation.value);
        } else if (bag.length > 0) {
            let minIndex = 0;
            for (let i = 1; i < bag.length; i += 1) {
                if ((bag[i] as number) < (bag[minIndex] as number)) {
                    minIndex = i;
                }
            }
            extracted.push(bag[minIndex] as number);
            bag.splice(minIndex, 1);
        }
    }
    return { extracted, remaining: [...bag].sort((a, b) => a - b) };
}

describe("Quickheap", () => {
    it("extracts minima in the same order as the naive multiset", () => {
        const frames = drain();
        const seen = frames
            .filter(
                (frame) =>
                    frame.codeLineNumber === 8 && frame.meta.op === "extract" && frame.meta.min !== null,
            )
            .map((frame) => frame.meta.min);
        const want = reference(input.ops);
        expect(seen).toEqual(want.extracted);
        expect(frames.at(-1)?.meta.remaining).toEqual(want.remaining);
    });

    it("agrees with the reference on a second workload", () => {
        const ops: QuickOp[] = [
            { op: "insert", value: 9 },
            { op: "insert", value: 2 },
            { op: "insert", value: 7 },
            { op: "extractMin" },
            { op: "insert", value: 1 },
            { op: "insert", value: 8 },
            { op: "extractMin" },
            { op: "extractMin" },
            { op: "insert", value: 3 },
            { op: "extractMin" },
        ];
        const frames = [...mod.run({ ops })];
        const seen = frames
            .filter(
                (frame) =>
                    frame.codeLineNumber === 8 && frame.meta.op === "extract" && frame.meta.min !== null,
            )
            .map((frame) => frame.meta.min);
        const want = reference(ops);
        expect(seen).toEqual(want.extracted);
        expect(frames.at(-1)?.meta.remaining).toEqual(want.remaining);
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const entity of frame.entities) {
                expect(entity.metadata).toHaveProperty("row");
                expect(entity.metadata).toHaveProperty("col");
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
