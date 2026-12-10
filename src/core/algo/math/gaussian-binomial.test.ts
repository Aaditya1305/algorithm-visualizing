import { describe, expect, it } from "vitest";
import mod from "./gaussian-binomial";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

/** Independent oracle: histogram of areas over all lattice paths in an a by b box. */
function pathAreaCounts(a: number, b: number): number[] {
    const counts: number[] = [];
    const walk = (x: number, y: number, area: number): void => {
        if (x === a && y === b) {
            counts[area] = (counts[area] ?? 0) + 1;
            return;
        }
        if (x < a) walk(x + 1, y, area + y);
        if (y < b) walk(x, y + 1, area);
    };
    walk(0, 0, 0);
    return counts;
}

function binomial(n: number, k: number): number {
    let result = 1;
    for (let i = 1; i <= k; i += 1) result = (result * (n - k + i)) / i;
    return result;
}

describe("GaussianBinomial", () => {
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

    it("matches the lattice-path area histogram", () => {
        for (const [n, k] of [[4, 2], [6, 3], [7, 2]] as Array<[number, number]>) {
            const list = frames({ n, k });
            const coefficients = list[list.length - 1]?.meta.coefficients as number[];
            const oracle = pathAreaCounts(k, n - k);
            const padded = Array.from({ length: Math.max(coefficients.length, oracle.length) }, (_, index) => coefficients[index] ?? 0);
            const expected = Array.from({ length: padded.length }, (_, index) => oracle[index] ?? 0);
            expect(padded).toEqual(expected);
        }
    });

    it("sums to the ordinary binomial and is symmetric", () => {
        for (const [n, k] of [[5, 2], [6, 3], [8, 4]] as Array<[number, number]>) {
            const list = frames({ n, k });
            const coefficients = list[list.length - 1]?.meta.coefficients as number[];
            expect(coefficients.reduce((total, value) => total + value, 0)).toBe(binomial(n, k));
            expect(coefficients).toEqual([...coefficients].reverse());
        }
    });
});
