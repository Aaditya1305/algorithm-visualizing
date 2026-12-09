/**
 * elimination-stack.test.ts – Property checks for the elimination stack.
 *
 * The observable behavior must be exactly that of a plain LIFO stack: every
 * pop result and the final stack are compared with a naive array stack.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./elimination-stack";

type Op = { op: "push"; value: number } | { op: "pop" };
const input = mod.defaultInput as { window: number; operations: Op[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function naive(): { results: Array<number | null>; final: number[] } {
    const stack: number[] = [];
    const results: Array<number | null> = [];
    for (const operation of input.operations) {
        if (operation.op === "push") {
            stack.push(operation.value);
        } else {
            results.push(stack.pop() ?? null);
        }
    }
    return { results, final: stack };
}

describe("EliminationStack", () => {
    it("produces the same pop sequence as a plain LIFO stack", () => {
        const frames = drain();
        const results = frames
            .filter((frame) => frame.meta.result !== undefined)
            .map((frame) => frame.meta.result);
        expect(results).toEqual(naive().results);
    });

    it("ends with the same logical stack contents", () => {
        const last = drain().at(-1);
        expect(last?.meta.finalStack).toEqual(naive().final);
    });

    it("never parks more than the window allows", () => {
        for (const frame of drain()) {
            expect((frame.meta.slots as number[]).length).toBeLessThanOrEqual(input.window);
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
