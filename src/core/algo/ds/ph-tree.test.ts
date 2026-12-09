/**
 * ph-tree.test.ts – Property checks for the PH-tree.
 *
 * A naive Map replays the same operation stream. After every operation the
 * generator's reported key/value map and lookup value are compared with it.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ph-tree";

type Op = { op: "put"; key: number; value: number } | { op: "get"; key: number } | { op: "remove"; key: number };
const input = mod.defaultInput as { operations: Op[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function referenceAfter(index: number): Map<number, number> {
    const map = new Map<number, number>();
    for (let i = 0; i <= index; i += 1) {
        const operation = input.operations[i] as Op;
        if (operation.op === "put") {
            map.set(operation.key, operation.value);
        } else if (operation.op === "remove") {
            map.delete(operation.key);
        }
    }
    return map;
}

function sortedEntries(map: Map<number, number>): string[] {
    return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([key, value]) => `${key}:${value}`);
}

describe("PhTree", () => {
    it("matches a naive Map after every operation", () => {
        const observed = new Map<number, VisualFrame>();
        for (const frame of drain()) {
            if (frame.meta.opIndex !== undefined) {
                observed.set(Number(frame.meta.opIndex), frame);
            }
        }
        expect(observed.size).toBe(input.operations.length);
        for (let i = 0; i < input.operations.length; i += 1) {
            const frame = observed.get(i) as VisualFrame;
            expect(frame.meta.map).toEqual(sortedEntries(referenceAfter(i)));
            if (frame.meta.value !== undefined) {
                const expected = referenceAfter(i).get(input.operations[i]?.key ?? -1) ?? null;
                expect(frame.meta.value).toBe(expected);
            }
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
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
