/**
 * rank-pairing-heap.test.ts – Property checks for the rank-pairing heap.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rank-pairing-heap";

const input = mod.defaultInput as { keys: number[]; extracts: number };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("RankPairingHeap", () => {
    it("extracts the sorted prefix and keeps the sorted suffix", () => {
        const last = drain().at(-1);
        const sorted = [...input.keys].sort((a, b) => a - b);
        expect(last?.meta.extracted).toEqual(sorted.slice(0, input.extracts));
        expect(last?.meta.remaining).toEqual(sorted.slice(input.extracts));
    });

    it("preserves heap order on every frame", () => {
        for (const frame of drain()) {
            const byId = new Map(frame.entities.map((entity) => [entity.id, entity]));
            for (const entity of frame.entities) {
                const parentId = entity.metadata.parentId;
                if (parentId === "root") {
                    continue;
                }
                const parent = byId.get(String(parentId));
                expect(parent).toBeDefined();
                expect(Number(parent?.value)).toBeLessThanOrEqual(Number(entity.value));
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
