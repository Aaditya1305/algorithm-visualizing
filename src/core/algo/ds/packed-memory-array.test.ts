/**
 * packed-memory-array.test.ts – Property checks for the packed memory array.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./packed-memory-array";

type PmaOp = { op: "insert"; key: number } | { op: "delete"; key: number } | { op: "search"; key: number };

const input = mod.defaultInput as { ops: PmaOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

/** Naive reference: a sorted array replayed one operation at a time. */
function reference(ops: PmaOp[]): Array<{ keys: number[]; found?: boolean }> {
    const set = new Set<number>();
    const out: Array<{ keys: number[]; found?: boolean }> = [];
    for (const operation of ops) {
        if (operation.op === "insert") {
            set.add(operation.key);
            out.push({ keys: [...set].sort((a, b) => a - b) });
        } else if (operation.op === "delete") {
            set.delete(operation.key);
            out.push({ keys: [...set].sort((a, b) => a - b) });
        } else {
            out.push({ keys: [...set].sort((a, b) => a - b), found: set.has(operation.key) });
        }
    }
    return out;
}

describe("PackedMemoryArray", () => {
    it("matches the naive sorted array after every operation", () => {
        const want = reference(input.ops);
        const got = drain().filter((frame) => frame.meta.result === true && frame.meta.op !== "done");
        expect(got.length).toBe(want.length);
        want.forEach((expected, index) => {
            const frame = got[index] as VisualFrame;
            expect(frame.meta.keys).toEqual(expected.keys);
            if (expected.found !== undefined) {
                expect(frame.meta.found).toBe(expected.found);
            }
        });
    });

    it("keeps occupied slots sorted and unique", () => {
        for (const frame of drain()) {
            const keys = frame.meta.keys as number[];
            expect(new Set(keys).size).toBe(keys.length);
            for (let i = 1; i < keys.length; i += 1) {
                expect(keys[i] as number).toBeGreaterThan(keys[i - 1] as number);
            }
            const capacity = frame.meta.capacity as number;
            expect(capacity & (capacity - 1)).toBe(0);
            expect(frame.entities.length).toBe(capacity);
            expect(frame.meta.count).toBe(keys.length);
        }
    });

    it("keeps large segments below the upper density bound after an operation", () => {
        for (const frame of drain().filter((f) => f.meta.result === true)) {
            const capacity = frame.meta.capacity as number;
            const occupancy = frame.entities.map((entity) => (entity.value as number) >= 0 ? 1 : 0);
            for (let size = 8; size <= capacity; size *= 2) {
                for (let start = 0; start + size <= capacity; start += size) {
                    let used = 0;
                    for (let i = start; i < start + size; i += 1) {
                        used += occupancy[i] as number;
                    }
                    expect(used).toBeLessThanOrEqual(Math.floor((size * 3) / 4));
                }
            }
        }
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
        expect(drain().length).toBeLessThan(2000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
