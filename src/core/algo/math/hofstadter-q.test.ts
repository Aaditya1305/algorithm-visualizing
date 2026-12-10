import { describe, expect, it } from "vitest";
import mod from "./hofstadter-q";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function reference(n: number, memo = new Map<number, number>()): number {
    if (n === 1 || n === 2) return 1;
    const cached = memo.get(n);
    if (cached !== undefined) return cached;
    const value = reference(n - reference(n - 1, memo), memo) + reference(n - reference(n - 2, memo), memo);
    memo.set(n, value);
    return value;
}

describe("HofstadterQ", () => {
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

    it("matches an independent memoized recursion", () => {
        for (const count of [3, 10, 30, 50]) {
            const list = frames({ count });
            const terms = list[list.length - 1]?.meta.terms as number[];
            expect(terms).toEqual(Array.from({ length: count }, (_, index) => reference(index + 1)));
        }
    });

    it("matches the known prefix", () => {
        const list = frames({ count: 10 });
        expect(list[list.length - 1]?.meta.terms).toEqual([1, 1, 2, 3, 3, 4, 5, 5, 6, 6]);
    });
});
