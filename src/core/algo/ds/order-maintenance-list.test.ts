/**
 * order-maintenance-list.test.ts – Property checks for the order-maintenance list.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./order-maintenance-list";

type OrderOp =
    | { op: "insertAfter"; after: number; key: number }
    | { op: "delete"; key: number }
    | { op: "compare"; a: number; b: number };

const input = mod.defaultInput as { ops: OrderOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

function sign(value: number): number {
    return value < 0 ? -1 : value > 0 ? 1 : 0;
}

/** Naive reference: replay the operations on a plain array. */
function reference(ops: OrderOp[]): Array<{ order: number[]; compare?: number }> {
    const list: number[] = [];
    const out: Array<{ order: number[]; compare?: number }> = [];
    for (const operation of ops) {
        if (operation.op === "insertAfter") {
            const at = operation.after === -1 ? 0 : list.indexOf(operation.after) + 1;
            list.splice(at, 0, operation.key);
            out.push({ order: [...list] });
        } else if (operation.op === "delete") {
            const at = list.indexOf(operation.key);
            if (at >= 0) {
                list.splice(at, 1);
            }
            out.push({ order: [...list] });
        } else {
            out.push({
                order: [...list],
                compare: sign(list.indexOf(operation.a) - list.indexOf(operation.b)),
            });
        }
    }
    return out;
}

describe("OrderMaintenanceList", () => {
    it("matches the naive list after every operation", () => {
        const want = reference(input.ops);
        const got = drain().filter((frame) => frame.meta.result === true);
        expect(got.length).toBe(want.length + 1);
        want.forEach((expected, index) => {
            const frame = got[index] as VisualFrame;
            expect(frame.meta.order).toEqual(expected.order);
            if (expected.compare !== undefined) {
                expect(frame.meta.compare).toBe(expected.compare);
            }
        });
        expect(got.at(-1)?.meta.order).toEqual(want.at(-1)?.order);
    });

    it("keeps labels strictly increasing", () => {
        for (const frame of drain()) {
            const labels = frame.meta.labels as number[];
            for (let i = 1; i < labels.length; i += 1) {
                expect(labels[i] as number).toBeGreaterThan(labels[i - 1] as number);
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
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
