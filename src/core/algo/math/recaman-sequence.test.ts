import { describe, expect, it } from "vitest";
import mod from "./recaman-sequence";
import type { VisualFrame } from "@/types";

const KNOWN = [
    0, 1, 3, 6, 2, 7, 13, 20, 12, 21, 11, 22, 10, 23, 9, 24, 8, 25, 43, 62,
];

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function terms(input: unknown): number[] {
    const list = frames(input);
    const raw = list[list.length - 1]?.meta["terms"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Recamán Sequence", () => {
    it("reproduces the known first terms", () => {
        expect(terms(mod.defaultInput)).toEqual(KNOWN);
    });

    it("follows the defining rule at every step and stays nonnegative", () => {
        for (const count of [5, 12, 20, 33]) {
            const sequence = terms({ terms: count });
            expect(sequence.length).toBe(count);
            sequence.forEach((value, n) => {
                expect(value).toBeGreaterThanOrEqual(0);
                if (n === 0) {
                    expect(value).toBe(0);
                    return;
                }
                const previous = sequence[n - 1] ?? 0;
                const backward = previous - n;
                const seenEarlier = sequence.slice(0, n).includes(backward);
                const expected = backward > 0 && !seenEarlier ? backward : previous + n;
                expect(value).toBe(expected);
            });
        }
    });

    it("clamps the requested length into a safe range", () => {
        expect(terms({ terms: 0 }).length).toBe(1);
        expect(terms({ terms: 1000 }).length).toBe(40);
        expect(terms({}).length).toBe(20);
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
