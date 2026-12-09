/** Independent oracle, frame shape, determinism, and termination for the Lucky Number Sieve. */
import { describe, expect, it } from "vitest";
import mod from "./lucky-number-sieve";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("cell");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

// Independent oracle: keep a plain list and drop every step-th position.
function oracle(limit: number): number[] {
    let list: number[] = [];
    for (let value = 1; value <= limit; value += 2) list.push(value);
    let i = 1;
    while (i < list.length) {
        const step = list[i] as number;
        if (step > list.length) break;
        const next: number[] = [];
        list.forEach((value, position) => {
            if ((position + 1) % step !== 0) next.push(value);
        });
        list = next;
        i += 1;
    }
    return list;
}

function survivors(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["survivors"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

const KNOWN_50 = [1, 3, 7, 9, 13, 15, 21, 25, 31, 33, 37, 43, 49];

describe("Lucky Number Sieve", () => {
    it("reproduces the known lucky numbers up to 50", () => {
        expect(survivors(mod.defaultInput)).toEqual(KNOWN_50);
    });

    for (const limit of [3, 10, 50, 100, 200]) {
        it(`matches the oracle up to ${limit}`, () => {
            expect(survivors({ limit })).toEqual(oracle(limit));
        });
    }

    it("produces only odd numbers, starting with 1 and 3", () => {
        const lucky = survivors({ limit: 200 });
        expect(lucky[0]).toBe(1);
        expect(lucky[1]).toBe(3);
        lucky.forEach((value) => expect(value % 2).toBe(1));
    });

    it("clamps the limit into a safe range", () => {
        expect(survivors({ limit: 0 })).toEqual(oracle(3));
        expect(survivors({}).length).toBe(KNOWN_50.length);
        expect(survivors({ limit: 100000 })).toEqual(oracle(200));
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
