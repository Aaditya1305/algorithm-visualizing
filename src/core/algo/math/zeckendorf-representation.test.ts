import { describe, expect, it } from "vitest";
import mod from "./zeckendorf-representation";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function fibonacci(limit: number): number[] {
    const fibs: number[] = [];
    let a = 1;
    let b = 2;
    while (a <= limit) {
        fibs.push(a);
        const next = a + b;
        a = b;
        b = next;
    }
    return fibs;
}

function bruteForce(n: number): number[][] {
    const fibs = fibonacci(n);
    const results: number[][] = [];
    for (let mask = 0; mask < 1 << fibs.length; mask += 1) {
        let sum = 0;
        let consecutive = false;
        let previous = false;
        const chosen: number[] = [];
        for (let index = 0; index < fibs.length; index += 1) {
            const bit = (mask >> index) & 1;
            if (bit === 1) {
                if (previous) consecutive = true;
                sum += fibs[index] as number;
                chosen.push(fibs[index] as number);
                previous = true;
            } else {
                previous = false;
            }
        }
        if (!consecutive && sum === n) results.push(chosen.sort((a, b) => b - a));
    }
    return results;
}

describe("ZeckendorfRepresentation", () => {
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

    it("is the unique non-consecutive representation", () => {
        for (const n of [1, 2, 4, 7, 13, 42, 100]) {
            const list = frames({ n });
            const final = list[list.length - 1];
            const chosen = final?.meta.chosen as number[];
            expect(chosen.reduce((sum, value) => sum + value, 0)).toBe(n);
            const candidates = bruteForce(n);
            expect(candidates).toHaveLength(1);
            expect(chosen).toEqual(candidates[0]);
        }
    });
});
