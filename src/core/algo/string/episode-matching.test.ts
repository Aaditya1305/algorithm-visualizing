/** Exhaustive minimal-window oracle, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./episode-matching";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function isSubsequence(pattern: string, text: string): boolean {
    let matched = 0;
    for (const char of text) {
        if (matched < pattern.length && char === pattern[matched]) matched += 1;
    }
    return matched === pattern.length;
}

/** Every inclusion-minimal window that contains the pattern as a subsequence. */
function minimalWindows(text: string, pattern: string): Array<[number, number]> {
    if (pattern.length === 0) return [];
    const valid: Array<[number, number]> = [];
    for (let left = 0; left < text.length; left += 1) {
        for (let right = left; right < text.length; right += 1) {
            if (isSubsequence(pattern, text.slice(left, right + 1))) valid.push([left, right]);
        }
    }
    return valid.filter(
        ([left, right]) => !valid.some(([otherLeft, otherRight]) =>
            (otherLeft !== left || otherRight !== right) && otherLeft >= left && otherRight <= right),
    );
}

function windows(input: unknown): Array<[number, number]> {
    const list = frames(input);
    return ((list[list.length - 1]?.meta["windows"] as number[][]) ?? []).map(
        (entry) => [entry[0] ?? 0, entry[1] ?? 0] as [number, number],
    );
}

function checkShape(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

describe("Episode Matching", () => {
    const cases: Array<[string, string]> = [
        ["abcabacbab", "abc"],
        ["aaaa", "aa"],
        ["xyzxyz", "abc"],
        ["abc", "abcd"],
        ["abacabac", "abc"],
        ["banana", "a"],
        ["aababcabcd", "abcd"],
    ];

    for (const [text, pattern] of cases) {
        it(`matches the exhaustive oracle for "${pattern}" in "${text}"`, () => {
            expect(windows({ text, pattern })).toEqual(minimalWindows(text, pattern));
        });
    }

    it("records windows whose ends cannot be pulled inward", () => {
        for (const [start, end] of windows(mod.defaultInput)) {
            expect(isSubsequence("abc", "abcabacbab".slice(start, end + 1))).toBe(true);
            if (start < end) expect(isSubsequence("abc", "abcabacbab".slice(start + 1, end + 1))).toBe(false);
            if (start < end) expect(isSubsequence("abc", "abcabacbab".slice(start, end))).toBe(false);
        }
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
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
