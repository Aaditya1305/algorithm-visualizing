import { describe, expect, it } from "vitest";
import mod from "./anagram-substring-search";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function bruteForce(text: string, pattern: string): number[] {
    const starts: number[] = [];
    const target = pattern.split("").sort().join("");
    for (let start = 0; start + pattern.length <= text.length; start += 1) {
        const window = text.slice(start, start + pattern.length).split("").sort().join("");
        if (window === target) starts.push(start);
    }
    return starts;
}

describe("AnagramSubstringSearch", () => {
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

    it("matches a brute-force anagram scan", () => {
        const cases: Array<[string, string]> = [
            ["cbaebabacd", "abc"],
            ["abab", "ab"],
            ["aaaaa", "aa"],
            ["xyz", "abcd"],
        ];
        for (const [text, pattern] of cases) {
            const list = frames({ text, pattern });
            const final = list[list.length - 1];
            expect(final?.meta.matches).toEqual(bruteForce(text, pattern));
        }
    });
});
