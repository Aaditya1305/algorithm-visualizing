import { describe, expect, it } from "vitest";
import mod from "./rowland-sequence";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function gcd(a: number, b: number): number {
    while (b !== 0) [a, b] = [b, a % b];
    return a;
}

function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        if (value % divisor === 0) return false;
    }
    return true;
}

describe("RowlandSequence", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the known prefix", () => {
        const list = frames({ count: 10 });
        expect(list[list.length - 1]?.meta.terms).toEqual([7, 8, 9, 10, 15, 18, 19, 20, 21, 22]);
    });

    it("follows the recurrence and every difference is 1 or prime", () => {
        const list = frames({ count: 30 });
        const terms = list[list.length - 1]?.meta.terms as number[];
        for (let index = 1; index < terms.length; index += 1) {
            const previous = terms[index - 1] as number;
            const current = terms[index] as number;
            const difference = current - previous;
            expect(difference).toBe(gcd(index + 1, previous));
            expect(difference === 1 || isPrime(difference)).toBe(true);
        }
    });
});
