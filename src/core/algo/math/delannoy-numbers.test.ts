import { describe, expect, it } from "vitest";
import mod from "./delannoy-numbers";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

const memo = new Map<string, number>();

/** Count paths directly from the three-step definition. */
function brute(m: number, n: number): number {
    if (m === 0 || n === 0) return 1;
    const key = `${m}-${n}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    const value = brute(m - 1, n) + brute(m, n - 1) + brute(m - 1, n - 1);
    memo.set(key, value);
    return value;
}

function result(input: unknown): number {
    const list = frames(input);
    return Number(list[list.length - 1]?.meta["value"]);
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Delannoy Numbers", () => {
    it("matches direct path counting for small lattices", () => {
        for (let m = 0; m <= 5; m += 1) {
            for (let n = 0; n <= 5; n += 1) {
                expect(result({ m, n })).toBe(brute(m, n));
            }
        }
    });

    it("is symmetric in its two arguments", () => {
        for (const [m, n] of [
            [1, 4],
            [2, 5],
            [3, 3],
            [0, 6],
        ]) {
            expect(result({ m, n })).toBe(result({ m: n, n: m }));
        }
    });

    it("solves the default input", () => {
        expect(result(mod.defaultInput)).toBe(1683);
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
