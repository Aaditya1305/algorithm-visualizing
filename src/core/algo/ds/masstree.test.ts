/**
 * masstree.test.ts - Model check, prefix sharing, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./masstree";
import type { VisualFrame } from "@/types";

interface Op {
    op?: "insert" | "delete";
    key?: string;
    value?: number;
}

interface Input {
    operations?: Op[];
    queries?: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Masstree", () => {
    it("answers lookups exactly like a map model", () => {
        const input: Input = {
            operations: [
                { op: "insert", key: "alpha", value: 1 },
                { op: "insert", key: "al", value: 2 },
                { op: "insert", key: "alp", value: 3 },
                { op: "insert", key: "beta", value: 4 },
                { op: "delete", key: "alp" },
                { op: "insert", key: "alpha", value: 9 },
            ],
            queries: ["alpha", "al", "alp", "beta", "b", "alpha2"],
        };
        const model = new Map<string, number>();
        for (const operation of input.operations ?? []) {
            const key = operation.key ?? "";
            if (operation.op === "delete") model.delete(key);
            else model.set(key, operation.value ?? 0);
        }
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const answers = frames.filter((frame) => typeof frame.meta["present"] === "boolean");
        expect(answers.length).toBe(input.queries?.length);
        for (const frame of answers) {
            const key = frame.meta["key"] as string;
            expect(frame.meta["present"]).toBe(model.has(key));
            if (model.has(key)) expect(frame.meta["value"]).toBe(model.get(key));
        }
        const last = frames[frames.length - 1];
        expect(last.meta["stored"]).toBe(model.size);
    });

    it("keeps a value and a child on the same entry for prefix keys", () => {
        const frames = [
            ...mod.run({
                operations: [
                    { op: "insert", key: "ab", value: 1 },
                    { op: "insert", key: "abc", value: 2 },
                ],
                queries: ["ab", "abc"],
            }),
        ];
        const answers = frames.filter((frame) => typeof frame.meta["present"] === "boolean");
        expect(answers.map((frame) => frame.meta["value"])).toEqual([1, 2]);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
