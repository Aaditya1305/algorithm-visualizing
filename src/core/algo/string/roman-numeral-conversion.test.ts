import { describe, expect, it } from "vitest";
import mod from "./roman-numeral-conversion";
import type { VisualFrame } from "@/types";

const VALUES: Record<string, number> = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
};

/** Independent Roman numeral parser using the subtractive rule. */
function parse(numeral: string): number {
    let total = 0;
    for (let i = 0; i < numeral.length; i += 1) {
        const value = VALUES[numeral[i] ?? ""] ?? 0;
        const next = VALUES[numeral[i + 1] ?? ""] ?? 0;
        total += value < next ? -value : value;
    }
    return total;
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function numeral(value: number): string {
    const list = frames({ value });
    return String(list[list.length - 1]?.meta["numeral"] ?? "");
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Roman Numeral Conversion", () => {
    it("round-trips every value from 1 to 3999 through an independent parser", () => {
        for (let value = 1; value <= 3999; value += 1) {
            const result = numeral(value);
            expect(result).toMatch(/^[IVXLCDM]+$/);
            expect(result.length).toBeLessThanOrEqual(15);
            expect(parse(result)).toBe(value);
        }
    });

    it("matches the canonical subtractive forms", () => {
        expect(numeral(4)).toBe("IV");
        expect(numeral(9)).toBe("IX");
        expect(numeral(40)).toBe("XL");
        expect(numeral(90)).toBe("XC");
        expect(numeral(400)).toBe("CD");
        expect(numeral(900)).toBe("CM");
        expect(numeral(1994)).toBe("MCMXCIV");
        expect(numeral(3999)).toBe("MMMCMXCIX");
    });

    it("falls back to a valid value for out-of-range input", () => {
        expect(numeral(0)).toBe("MCMXCIV");
        expect(numeral(-5)).toBe("MCMXCIV");
        expect(numeral(10000)).toBe("MCMXCIV");
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkShape(frames(mod.defaultInput));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(
            JSON.stringify(frames(mod.defaultInput)),
        );
    });
});
