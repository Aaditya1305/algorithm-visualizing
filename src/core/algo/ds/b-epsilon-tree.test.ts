/**
 * b-epsilon-tree.test.ts - Model check, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./b-epsilon-tree";
import type { VisualFrame } from "@/types";

interface Op {
    op?: "insert" | "delete";
    key?: number;
    value?: number;
}

interface Input {
    operations?: Op[];
    queries?: number[];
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

describe("B-epsilon tree", () => {
    it("answers queries exactly like a map model", () => {
        const input: Input = {
            operations: [
                { op: "insert", key: 4, value: 44 },
                { op: "insert", key: 1, value: 11 },
                { op: "insert", key: 6, value: 66 },
                { op: "insert", key: 4, value: 40 },
                { op: "delete", key: 1 },
                { op: "insert", key: 2, value: 22 },
            ],
            queries: [4, 1, 6, 2, 7],
        };
        const model = new Map<number, number>();
        for (const operation of input.operations ?? []) {
            const key = operation.key ?? 0;
            if (operation.op === "delete") model.delete(key);
            else model.set(key, operation.value ?? key);
        }
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const answers = frames.filter((frame) => typeof frame.meta["present"] === "boolean");
        expect(answers.length).toBe(input.queries?.length);
        for (const frame of answers) {
            const key = frame.meta["query"] as number;
            expect(frame.meta["present"]).toBe(model.has(key));
            if (model.has(key)) expect(frame.meta["value"]).toBe(model.get(key));
        }
        const last = frames[frames.length - 1];
        expect(last.meta["stored"]).toBe([...model.keys()].sort((a, b) => a - b).join(","));
    });

    it("never loses a buffered message when drained", () => {
        const keys = [0, 1, 2, 3, 4, 5, 6, 7];
        const frames = [
            ...mod.run({
                operations: keys.map((key) => ({ op: "insert" as const, key, value: key * 10 })),
                queries: keys,
            }),
        ];
        const last = frames[frames.length - 1];
        expect(last.meta["stored"]).toBe(keys.join(","));
        expect(last.meta["buffered"]).toBe(0);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
