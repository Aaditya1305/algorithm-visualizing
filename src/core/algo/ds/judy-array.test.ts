/**
 * judy-array.test.ts – Property checks for Judy Array.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import judyArray from "./judy-array";

const input = judyArray.defaultInput as {
    operations: Array<{ op: "insert" | "search" | "delete"; key: number; value?: number }>;
};

function collect(): VisualFrame[] {
    return [...judyArray.run(judyArray.defaultInput)];
}

describe("JudyArray", () => {
    it("matches a naive Map after every operation", () => {
        const reference = new Map<number, number>();
        const snapshots: Array<Array<[number, number]>> = [];
        const searchResults: boolean[] = [];
        for (const operation of input.operations) {
            if (operation.op === "insert") {
                reference.set(operation.key, operation.value ?? 1);
            } else if (operation.op === "delete") {
                reference.delete(operation.key);
            } else {
                searchResults.push(reference.has(operation.key));
            }
            snapshots.push([...reference.entries()].sort((a, b) => a[0] - b[0]));
        }
        snapshots.push([...reference.entries()].sort((a, b) => a[0] - b[0]));

        const frames = collect();
        const withEntries = frames.filter((frame) => Array.isArray(frame.meta.entries)).slice(1);
        const frameSnapshots = withEntries.map((frame) =>
            (frame.meta.entries as number[][]).map(
                ([k, v]) => [k ?? 0, v ?? 0] as [number, number],
            ),
        );
        expect(frameSnapshots).toEqual(snapshots);

        const searches = frames
            .filter((frame) => frame.meta.op === "search" && Array.isArray(frame.meta.entries))
            .map((frame) => frame.meta.found);
        expect(searches).toEqual(searchResults);
    });

    it("keeps trie entities and edges consistent", () => {
        for (const frame of collect()) {
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
