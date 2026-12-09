/**
 * bw-tree.test.ts – Property checks for the Bw-tree.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bw-tree";

type BwOp =
    | { op: "insert"; key: number; value: number }
    | { op: "delete"; key: number }
    | { op: "search"; key: number };

const input = mod.defaultInput as { ops: BwOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

/** Naive reference: an ordered map replayed one operation at a time. */
function reference(ops: BwOp[]): Array<{ keys: number[]; found?: boolean }> {
    const map = new Map<number, number>();
    const out: Array<{ keys: number[]; found?: boolean }> = [];
    for (const operation of ops) {
        if (operation.op === "insert") {
            map.set(operation.key, operation.value);
            out.push({ keys: [...map.keys()].sort((a, b) => a - b) });
        } else if (operation.op === "delete") {
            map.delete(operation.key);
            out.push({ keys: [...map.keys()].sort((a, b) => a - b) });
        } else {
            out.push({
                keys: [...map.keys()].sort((a, b) => a - b),
                found: map.has(operation.key),
            });
        }
    }
    return out;
}

describe("BwTree", () => {
    it("matches the naive ordered map after every operation", () => {
        const want = reference(input.ops);
        const got = drain().filter((frame) => frame.meta.result === true);
        expect(got.length).toBe(want.length);
        want.forEach((expected, index) => {
            const frame = got[index] as VisualFrame;
            expect(frame.meta.contents).toEqual(expected.keys);
            if (expected.found !== undefined) {
                expect(frame.meta.found).toBe(expected.found);
            }
        });
    });

    it("keeps pages partitioned and delta chains short", () => {
        for (const frame of drain()) {
            const contents = frame.meta.contents as number[];
            expect(new Set(contents).size).toBe(contents.length);
            const mapping = frame.meta.mapping as number[][];
            for (const [, depth] of mapping) {
                expect(depth as number).toBeLessThanOrEqual(3);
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
