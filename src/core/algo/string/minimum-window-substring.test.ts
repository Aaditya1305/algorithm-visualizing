/** Brute-force minimum window, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./minimum-window-substring";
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

function covers(segment: string, pattern: string): boolean {
    const need = new Map<string, number>();
    for (const char of pattern) need.set(char, (need.get(char) ?? 0) + 1);
    for (const char of segment) {
        const count = need.get(char);
        if (count !== undefined) need.set(char, count - 1);
    }
    return [...need.values()].every((count) => count <= 0);
}

/** Length of the shortest covering window, or 0 when none exists. */
function brute(text: string, pattern: string): number {
    if (pattern.length === 0) return 0;
    let best = Infinity;
    for (let i = 0; i < text.length; i += 1) {
        for (let j = i; j < text.length; j += 1) {
            if (covers(text.slice(i, j + 1), pattern)) best = Math.min(best, j - i + 1);
        }
    }
    return best === Infinity ? 0 : best;
}

describe("Minimum Window Substring", () => {
    const cases: Array<[string, string]> = [
        ["ADOBECODEBANC", "ABC"],
        ["a", "a"],
        ["a", "b"],
        ["aa", "aa"],
        ["ab", "ba"],
        ["AABBCAC", "AABC"],
        ["xyz", "xyzxyz"],
        ["", "a"],
        ["abc", ""],
    ];

    for (const [text, pattern] of cases) {
        it(`finds the shortest window of "${text}" for "${pattern}"`, () => {
            const frames = [...mod.run({ text, pattern })];
            checkFrames(frames, pattern.length > 0 && text.length > 0 && brute(text, pattern) > 0);
            const final = frames[frames.length - 1]?.meta;
            expect(final?.["bestLength"]).toBe(brute(text, pattern));
            const best = String(final?.["best"] ?? "");
            if (best.length > 0) expect(covers(best, pattern)).toBe(true);
        });
    }

    it("returns BANC for the classic example", () => {
        const frames = [...mod.run({ text: "ADOBECODEBANC", pattern: "ABC" })];
        expect(frames[frames.length - 1]?.meta["best"]).toBe("BANC");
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
