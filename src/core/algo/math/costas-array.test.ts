import { describe, expect, it } from "vitest";
import mod from "./costas-array";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function isCostas(permutation: number[]): boolean {
    const seen = new Set<string>();
    for (let i = 0; i < permutation.length; i += 1) {
        for (let j = i + 1; j < permutation.length; j += 1) {
            const key = `${j - i},${(permutation[j] as number) - (permutation[i] as number)}`;
            if (seen.has(key)) return false;
            seen.add(key);
        }
    }
    return true;
}

describe("CostasArray", () => {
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

    it("matches the Welch formula and is a Costas permutation", () => {
        for (const p of [5, 7, 11]) {
            const list = frames({ p, shift: 1 });
            const final = list[list.length - 1];
            const permutation = final?.meta.permutation as number[];
            const g = final?.meta.g as number;

            expect([...permutation].sort((a, b) => a - b)).toEqual(
                Array.from({ length: p - 1 }, (_, index) => index),
            );
            expect(isCostas(permutation)).toBe(true);

            const direct: number[] = [];
            let value = g % p;
            for (let i = 0; i < p - 1; i += 1) {
                direct.push(value - 1);
                value = (value * g) % p;
            }
            expect(permutation).toEqual(direct);
        }
    });

    it("reports the expected permutation for p = 5", () => {
        const list = frames({ p: 5, shift: 1 });
        expect(list[list.length - 1]?.meta.permutation).toEqual([1, 3, 2, 0]);
    });
});
