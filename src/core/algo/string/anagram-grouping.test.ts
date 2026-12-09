/** Grouping brute-force check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./anagram-grouping";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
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

function keyOf(word: string): string {
    return word.split("").sort().join("");
}

function reference(words: string[]): string[][] {
    const groups = new Map<string, string[]>();
    const order: string[] = [];
    for (const word of words) {
        const key = keyOf(word);
        let bucket = groups.get(key);
        if (!bucket) {
            bucket = [];
            groups.set(key, bucket);
            order.push(key);
        }
        bucket.push(word);
    }
    return order.map((key) => groups.get(key) ?? []);
}

describe("Anagram Grouping", () => {
    const cases = [
        ["listen", "silent", "enlist", "google", "gooegl", "cat", "tac"],
        ["abc", "cba", "bac", "xyz"],
        ["a"],
        ["ab", "ba", "ab"],
    ];

    for (const words of cases) {
        it(`groups ${words.length} word(s)`, () => {
            const frames = [...mod.run({ words })];
            checkFrames(frames, true);
            const groups = frames[frames.length - 1]?.meta["groups"] as string[][];
            expect(groups).toEqual(reference(words));

            const flattened = groups.flat();
            expect(flattened.length).toBe(words.length);
            expect([...flattened].sort()).toEqual([...words].sort());
            for (const group of groups) {
                const keys = new Set(group.map(keyOf));
                expect(keys.size).toBe(1);
            }
        });
    }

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
