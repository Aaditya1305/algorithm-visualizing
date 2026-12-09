/** elimination-backoff-stack.test.ts - Pairing property, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./elimination-backoff-stack";
import type { VisualFrame } from "@/types";

interface Op {
    type: "push" | "pop";
    value?: number;
}

interface Input {
    ops: Op[];
    slots: number;
}

function pushValues(ops: Op[]): number[] {
    const values: number[] = [];
    for (const op of ops) {
        if (op.type === "push") values.push(Math.floor(Number(op.value ?? 0)));
    }
    return values;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.entities.length).toBe(2 * (frame.meta["cols"] as number));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Elimination Stack", () => {
    const input = mod.defaultInput as Input;

    it("pairs every elimination with a matching pop result", () => {
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!;
        const all = final.meta["popResults"] as number[];
        const pops = input.ops.filter((o) => o.type === "pop").length;
        expect(all.length).toBe(pops);
        const results = all.filter((v) => v >= 0);

        const available = new Map<number, number>();
        for (const value of pushValues(input.ops)) available.set(value, (available.get(value) ?? 0) + 1);
        const seen = new Set<number>();
        for (const result of results) {
            expect(available.get(result) ?? 0).toBeGreaterThan(0);
            expect(seen.has(result)).toBe(false);
            seen.add(result);
            available.set(result, (available.get(result) ?? 0) - 1);
        }

        for (const pair of final.meta["pairings"] as string[]) {
            const value = Number(pair.slice(1).split("/")[0]);
            expect(results).toContain(value);
        }
    });

    it("never exceeds one pending request per slot", () => {
        const frames = [...mod.run(input)];
        for (const frame of frames) {
            const slots = frame.meta["slots"] as number[];
            expect(slots.length).toBe(input.slots);
            expect(slots.every((s) => s >= -2)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(input)].map((f) => f.description);
        const b = [...mod.run(input)].map((f) => f.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
