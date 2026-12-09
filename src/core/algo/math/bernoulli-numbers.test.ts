/** bernoulli-numbers.test.ts - Independent recurrence, known values, frame shape, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./bernoulli-numbers";
import type { VisualFrame } from "@/types";

interface Frac {
    n: bigint;
    d: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
    let x = a < 0n ? -a : a;
    let y = b < 0n ? -b : b;
    while (y !== 0n) {
        [x, y] = [y, x % y];
    }
    return x;
}

function norm(n: bigint, d: bigint): Frac {
    let numerator = n;
    let denominator = d;
    if (denominator < 0n) {
        numerator = -numerator;
        denominator = -denominator;
    }
    const g = gcd(numerator, denominator) || 1n;
    return { n: numerator / g, d: denominator / g };
}

function add(a: Frac, b: Frac): Frac {
    return norm(a.n * b.d + b.n * a.d, a.d * b.d);
}

function mulInt(a: Frac, k: number): Frac {
    return norm(a.n * BigInt(k), a.d);
}

function show(value: Frac): string {
    return value.d === 1n ? String(value.n) : `${value.n}/${value.d}`;
}

function binom(n: number, k: number): bigint {
    let result = 1n;
    for (let i = 0; i < k; i += 1) result = (result * BigInt(n - i)) / BigInt(i + 1);
    return result;
}

function reference(count: number): Frac[] {
    const values: Frac[] = [{ n: 1n, d: 1n }];
    for (let m = 1; m < count; m += 1) {
        let sum: Frac = { n: 0n, d: 1n };
        for (let k = 0; k < m; k += 1) sum = add(sum, mulInt(values[k], Number(binom(m + 1, k))));
        values.push(norm(-sum.n, sum.d * BigInt(m + 1)));
    }
    return values;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Bernoulli numbers", () => {
    it("matches the independent recurrence (Akiyama convention has B1 = +1/2)", () => {
        const count = 12;
        const frames = [...mod.run({ count })];
        checkFrames(frames);
        const produced = frames[frames.length - 1].meta["B"] as string[];
        const expected = reference(count).map(show);
        expect(produced.length).toBe(count);
        for (let m = 0; m < count; m += 1) {
            if (m === 1) {
                expect(produced[m]).toBe("1/2");
            } else {
                expect(produced[m]).toBe(expected[m]);
            }
        }
    });

    it("matches the textbook values", () => {
        const frames = [...mod.run({ count: 12 })];
        const produced = frames[frames.length - 1].meta["B"] as string[];
        const known = ["1", "1/2", "1/6", "0", "-1/30", "0", "1/42", "0", "-1/30", "0", "5/66", "0"];
        expect(produced).toEqual(known);
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
