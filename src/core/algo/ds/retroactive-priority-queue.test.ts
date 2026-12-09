/**
 * retroactive-priority-queue.test.ts – Property checks for the replay model.
 *
 * The reference implementation below is deliberately written independently of
 * the module: it replays a timeline with a sorted array and is used to check
 * that editing the past equals replaying the edited history.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./retroactive-priority-queue";

interface Operation {
    type: "insert" | "extract";
    key: number;
}

interface Edit {
    kind: "insert" | "delete";
    at: number;
    operation?: Operation;
}

const input = mod.defaultInput as { operations: Operation[]; edits: Edit[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function reference(operations: Operation[]): { extracted: number[]; heap: number[] } {
    let heap: number[] = [];
    const extracted: number[] = [];
    for (const operation of operations) {
        if (operation.type === "insert") {
            heap = [...heap, operation.key].sort((a, b) => a - b);
        } else if (heap.length > 0) {
            extracted.push(heap[0] as number);
            heap = heap.slice(1);
        }
    }
    return { extracted, heap };
}

function finalMeta(frames: VisualFrame[]): { extracted: number[]; heap: number[] } {
    const meta = frames.at(-1)?.meta;
    return {
        extracted: (meta?.extracted as number[]) ?? [],
        heap: (meta?.heap as number[]) ?? [],
    };
}

describe("RetroactivePriorityQueue", () => {
    it("matches a replay of the edited history", () => {
        const edited = [...input.operations];
        for (const edit of input.edits) {
            const at = Math.max(0, Math.min(edit.at, edited.length));
            if (edit.kind === "insert" && edit.operation) {
                edited.splice(at, 0, edit.operation);
            } else if (edit.kind === "delete") {
                edited.splice(at, 1);
            }
        }
        const result = finalMeta(drain());
        const expected = reference(edited);
        expect(result.extracted).toEqual(expected.extracted);
        expect(result.heap).toEqual(expected.heap);
    });

    it("restores the original state after inserting and deleting the same operation", () => {
        const baseline = finalMeta(drain({ operations: input.operations, edits: [] }));
        const roundTrip = finalMeta(
            drain({
                operations: input.operations,
                edits: [
                    { kind: "insert", at: 2, operation: { type: "insert", key: 42 } },
                    { kind: "delete", at: 2 },
                ],
            }),
        );
        expect(roundTrip).toEqual(baseline);
    });

    it("a retroactive delete equals replaying without that operation", () => {
        const without = [...input.operations];
        without.splice(1, 1);
        const result = finalMeta(
            drain({ operations: input.operations, edits: [{ kind: "delete", at: 1 }] }),
        );
        expect(result).toEqual(reference(without));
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
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
