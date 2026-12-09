/** Independent oracle, frame shape, determinism, and termination for the Happy Number test. */
import { describe, expect, it } from "vitest";
import mod from "./happy-number";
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

function squareDigits(n: number): number {
    return String(n)
        .split("")
        .reduce((total, digit) => total + Number(digit) ** 2, 0);
}

// Independent oracle: remember visited values until 1 or a repeat.
function isHappy(n: number): boolean {
    const seen = new Set<number>();
    let value = n;
    while (value !== 1 && !seen.has(value)) {
        seen.add(value);
        value = squareDigits(value);
    }
    return value === 1;
}

function verdict(input: unknown): boolean {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta["happy"] === true;
}

const HAPPY_UNDER_100 = [1, 7, 10, 13, 19, 23, 28, 31, 32, 44, 49, 68, 70, 79, 82, 86, 91, 94, 97, 100];

describe("Happy Number Test", () => {
    it("agrees with the known happy numbers under 100", () => {
        const found: number[] = [];
        for (let n = 1; n <= 100; n += 1) if (verdict({ n })) found.push(n);
        expect(found).toEqual(HAPPY_UNDER_100);
    });

    for (const n of [1, 2, 3, 4, 7, 19, 20, 97, 99, 100, 999, 1000]) {
        it(`matches the set-based oracle for ${n}`, () => {
            expect(verdict({ n })).toBe(isHappy(n));
        });
    }

    it("the slow pointer always lands on 1 or on the unhappy cycle", () => {
        for (const n of [2, 3, 4, 5, 6, 8, 9, 11, 12]) {
            const frames = [...mod.run({ n })];
            const meta = frames[frames.length - 1]?.meta as Record<string, unknown>;
            expect(meta["happy"]).toBe(false);
            expect([4, 16, 37, 58, 89, 145, 42, 20]).toContain(meta["slow"]);
        }
    });

    it("clamps the input into a safe range", () => {
        expect(verdict({ n: 0 })).toBe(true);
        expect(verdict({ n: -7 })).toBe(true);
        expect(verdict({})).toBe(true);
        expect(verdict({ n: Number.NaN })).toBe(true);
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
