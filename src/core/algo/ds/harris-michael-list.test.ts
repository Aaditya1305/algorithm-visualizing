/**
 * harris-michael-list.test.ts – Property checks for the Harris-Michael list.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./harris-michael-list";

type ListOp =
    | { op: "insert"; key: number; value?: number }
    | { op: "delete"; key: number }
    | { op: "contains"; key: number };

const input = mod.defaultInput as { ops: ListOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

/** Naive reference: an ordered map replayed one operation at a time. */
function reference(ops: ListOp[]): Array<{ keys: number[]; found?: boolean }> {
    const map = new Map<number, number>();
    const out: Array<{ keys: number[]; found?: boolean }> = [];
    for (const operation of ops) {
        if (operation.op === "insert") {
            const existed = map.has(operation.key);
            map.set(operation.key, operation.value ?? operation.key);
            out.push({ keys: [...map.keys()].sort((a, b) => a - b), found: !existed });
        } else if (operation.op === "delete") {
            const existed = map.delete(operation.key);
            out.push({ keys: [...map.keys()].sort((a, b) => a - b), found: existed });
        } else {
            out.push({
                keys: [...map.keys()].sort((a, b) => a - b),
                found: map.has(operation.key),
            });
        }
    }
    return out;
}

describe("HarrisMichaelList", () => {
    it("matches the naive ordered map after every operation", () => {
        const want = reference(input.ops);
        const got = drain()
            .filter((frame) => frame.meta.result === true && frame.meta.op !== "done")
            .map((frame) => ({ keys: frame.meta.contents as number[], found: frame.meta.found }));
        expect(got.length).toBe(want.length);
        want.forEach((expected, index) => {
            expect(got[index]?.keys).toEqual(expected.keys);
            if (expected.found !== undefined) {
                expect(got[index]?.found).toBe(expected.found);
            }
        });
    });

    it("keeps the physical list sorted and marked nodes out of the contents", () => {
        for (const frame of drain()) {
            const physical = frame.meta.physical as number[];
            for (let i = 1; i < physical.length; i += 1) {
                expect(physical[i] as number).toBeGreaterThan(physical[i - 1] as number);
            }
            const contents = frame.meta.contents as number[];
            const marked = frame.meta.marked as number[];
            for (const key of marked) {
                expect(contents).not.toContain(key);
            }
            expect([...contents].sort((a, b) => a - b)).toEqual(contents);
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
        expect(drain().length).toBeLessThan(2000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
