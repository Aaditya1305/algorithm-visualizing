/** Brute-force subsequence check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./subsequence-automaton";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function isSubsequence(text: string, query: string): boolean {
    let i = 0;
    for (const char of text) {
        if (i < query.length && char === query[i]) i += 1;
    }
    return i === query.length;
}

describe("Subsequence Automaton", () => {
    const cases: Array<{ text: string; queries: string[] }> = [
        { text: "abacab", queries: ["abc", "aab", "cab", "da", ""] },
        { text: "", queries: ["", "a"] },
        { text: "aaaa", queries: ["aaaa", "aaaaa", "aa"] },
        { text: "xyz", queries: ["x", "xz", "zy", "xyz"] },
        { text: "mississippi", queries: ["mssp", "miss", "ippi", "sip", "xyz"] },
    ];

    for (const { text, queries } of cases) {
        it(`matches brute force for "${text}"`, () => {
            const frames = [...mod.run({ text, queries })];
            checkFrames(frames, text.length > 0 && queries.some((q) => isSubsequence(text, q)) && queries.some((q) => !isSubsequence(text, q)));
            const final = frames[frames.length - 1]?.meta;
            const expected = queries.map((query) => (isSubsequence(text, query) ? 1 : 0));
            expect(final?.["results"]).toEqual(expected);
            expect(final?.["accepted"]).toEqual(queries.filter((query) => isSubsequence(text, query)));
        });
    }

    it("records a valid embedding for every accepted query", () => {
        const frames = [...mod.run({ text: "abacab", queries: ["abc"] })];
        const matches = frames.filter((f) => f.codeLineNumber === 4).map((f) => f.meta["matched"] as number[]);
        const last = matches[matches.length - 1] ?? [];
        expect(last).toEqual([...last].sort((a, b) => a - b));
        const text = "abacab";
        expect(last.map((index) => text[index]).join("")).toBe("abc");
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
