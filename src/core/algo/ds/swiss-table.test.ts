/**
 * swiss-table.test.ts – Property checks for the Swiss Table.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import swissTable from "./swiss-table";

const input = swissTable.defaultInput as {
    operations: Array<{ op: "insert" | "lookup" | "delete"; key: number }>;
};

function collect(): VisualFrame[] {
    return [...swissTable.run(swissTable.defaultInput)];
}

/** Naive reference: a Set with the same operations. */
function naive(): { entries: number[]; lookups: Array<[number, boolean]> } {
    const set = new Set<number>();
    const lookups: Array<[number, boolean]> = [];
    for (const operation of input.operations) {
        if (operation.op === "insert") {
            set.add(operation.key);
        } else if (operation.op === "delete") {
            set.delete(operation.key);
        } else {
            lookups.push([operation.key, set.has(operation.key)]);
        }
    }
    return { entries: [...set].sort((a, b) => a - b), lookups };
}

describe("SwissTable", () => {
    it("matches the naive set for every lookup and the final contents", () => {
        const frames = collect();
        const reference = naive();
        const lookups = frames
            .filter((frame) => frame.meta.op === "lookup")
            .map((frame) => [frame.meta.key, frame.meta.found]);
        expect(lookups).toEqual(reference.lookups);
        expect(frames.at(-1)?.meta.entries).toEqual(reference.entries);
    });

    it("keeps the capacity a power of two and the load factor at most 7/8", () => {
        const frames = collect();
        for (const frame of frames) {
            const capacity = frame.meta.capacity;
            const size = frame.meta.size;
            if (typeof capacity !== "number" || typeof size !== "number") {
                continue;
            }
            expect(capacity & (capacity - 1)).toBe(0);
            expect(size).toBeLessThanOrEqual(Math.floor((capacity * 7) / 8));
            expect(frame.entities.length).toBe(capacity);
        }
    });

    it("never stores the same key twice", () => {
        const last = collect().at(-1);
        const entries = last?.meta.entries as number[];
        expect(new Set(entries).size).toBe(entries.length);
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((e) => e.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
