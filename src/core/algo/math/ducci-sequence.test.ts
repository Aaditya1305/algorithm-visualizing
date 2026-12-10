/** Independent oracle, frame shape, determinism, and termination for Ducci. */
import { describe, expect, it } from "vitest";
import mod from "./ducci-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("bar");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

// Independent oracle: plain simulation with a visited set.
function oracle(values: number[]): number[] {
    let tuple = [...values];
    const seen = new Set<string>();
    for (let guard = 0; guard < 100; guard += 1) {
        const key = tuple.join(",");
        if (tuple.every((value) => value === 0) || seen.has(key)) break;
        seen.add(key);
        tuple = tuple.map((value, index) => Math.abs(value - (tuple[(index + 1) % tuple.length] as number)));
    }
    return tuple;
}

function finalMeta(input: unknown): Record<string, unknown> {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta as Record<string, unknown>;
}

describe("Ducci Sequence", () => {
    for (const values of [[1, 3, 5, 7], [0, 0, 0, 0], [2, 4, 6, 8], [7, 1, 9, 3], [5, 5, 1, 5]]) {
        it(`matches the oracle for (${values.join(", ")})`, () => {
            const meta = finalMeta({ values });
            expect(meta["tuple"]).toEqual(oracle(values));
        });
    }

    it("reaches the zero tuple from (1, 3, 5, 7)", () => {
        const meta = finalMeta(mod.defaultInput);
        expect(meta["zero"]).toBe(true);
        expect(meta["tuple"]).toEqual([0, 0, 0, 0]);
        expect(meta["steps"]).toBe(5);
    });

    it("every recorded transition is the cyclic adjacent difference", () => {
        const meta = finalMeta({ values: [7, 1, 9, 3] });
        const history = meta["history"] as number[][];
        expect(history.length).toBeGreaterThan(0);
        history.forEach((tuple, index) => {
            const expected = tuple.map((value, i) => Math.abs(value - (tuple[(i + 1) % tuple.length] as number)));
            const next = index + 1 < history.length ? history[index + 1] : (meta["tuple"] as number[]);
            expect(next).toEqual(expected);
        });
    });

    it("normalizes malformed input into a four-entry nonnegative tuple", () => {
        const meta = finalMeta({ values: [-3, 2.9, Number.NaN] });
        const tuple = meta["tuple"] as number[];
        expect(tuple.length).toBe(4);
        tuple.forEach((value) => {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
        });
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
