/**
 * tlsf-allocator.test.ts – Property checks for the TLSF allocator.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tlsf-allocator";

type AllocOp = { op: "alloc"; size: number } | { op: "free"; id: number };

const input = mod.defaultInput as { poolSize: number; ops: AllocOp[] };

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

/** Naive accounting reference: a live map plus the total free bytes. */
function reference(poolSize: number, ops: AllocOp[]) {
    const live = new Map<number, number>();
    let free = poolSize;
    let nextId = 1;
    const verdicts: Array<{ op: string; ok: boolean; id?: number }> = [];
    for (const operation of ops) {
        if (operation.op === "alloc") {
            const ok = free >= operation.size;
            const verdict: { op: string; ok: boolean; id?: number } = { op: "alloc", ok };
            if (ok) {
                live.set(nextId, operation.size);
                verdict.id = nextId;
                nextId += 1;
                free -= operation.size;
            }
            verdicts.push(verdict);
        } else {
            const size = live.get(operation.id);
            verdicts.push({ op: "free", ok: size !== undefined });
            if (size !== undefined) {
                free += size;
                live.delete(operation.id);
            }
        }
    }
    return { verdicts, live, free };
}

describe("TLSF Allocator", () => {
    it("matches the naive accounting reference operation by operation", () => {
        const want = reference(input.poolSize, input.ops);
        const results = drain().filter((frame) => frame.meta.result === true);
        const ops = results.filter((frame) => frame.meta.op !== "done");
        expect(ops.length).toBe(want.verdicts.length);
        want.verdicts.forEach((verdict, index) => {
            const frame = ops[index] as VisualFrame;
            expect(frame.meta.op).toBe(verdict.op);
            expect(frame.meta.ok).toBe(verdict.ok);
            if (verdict.id !== undefined) {
                expect(frame.meta.allocId).toBe(verdict.id);
            }
        });
        const last = results.at(-1) as VisualFrame;
        expect(last.meta.allocatedSizes).toEqual([...want.live.values()].sort((a, b) => a - b));
        expect(last.meta.freeBytes).toBe(want.free);
    });

    it("keeps the pool partitioned into contiguous blocks", () => {
        for (const frame of drain()) {
            const blocks = frame.meta.blocks as number[][];
            const sorted = [...blocks].sort((a, b) => (a[1] as number) - (b[1] as number));
            let cursor = 0;
            let free = 0;
            for (const [id, addr, size, isFree] of sorted) {
                expect(id).toBeTypeOf("number");
                expect(addr).toBe(cursor);
                expect(size as number).toBeGreaterThan(0);
                cursor += size as number;
                if (isFree === 1) {
                    free += size as number;
                }
            }
            expect(cursor).toBe(input.poolSize);
            expect(free).toBe(frame.meta.freeBytes);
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
