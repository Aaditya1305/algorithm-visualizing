/** Brute-force optimality bound, containment, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./shortest-common-superstring";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function overlap(a: string, b: string): number {
    const max = Math.min(a.length, b.length);
    for (let k = max; k > 0; k -= 1) if (a.slice(a.length - k) === b.slice(0, k)) return k;
    return 0;
}

function optimal(words: string[]): number {
    if (words.length === 0) return 0;
    let best = Infinity;
    const used = new Array(words.length).fill(false);
    const dfs = (last: number, count: number, total: number): void => {
        if (count === words.length) {
            best = Math.min(best, total);
            return;
        }
        for (let i = 0; i < words.length; i += 1) {
            if (used[i]) continue;
            used[i] = true;
            dfs(i, count + 1, count === 0 ? (words[i] as string).length : total + (words[i] as string).length - overlap(words[last] as string, words[i] as string));
            used[i] = false;
        }
    };
    dfs(-1, 0, 0);
    return best;
}

describe("Shortest Common Superstring (Greedy)", () => {
    const cases = [
        ["ABC", "BCA", "CAB"],
        ["AB", "BC"],
        ["AB", "BA"],
        ["A", "B"],
        ["ABCD", "CDEF", "EFGH"],
        ["ABC", "ABC"],
        ["ABC", "B"],
        ["A"],
        [],
        ["", "AB"],
    ];

    for (const words of cases) {
        it(`keeps every word for ${JSON.stringify(words)}`, () => {
            const frames = [...mod.run({ words })];
            checkFrames(frames, words.length >= 2);
            const final = frames[frames.length - 1]?.meta;
            const result = String(final?.["result"] ?? "");
            for (const word of words) expect(result.includes(word)).toBe(true);
            expect(result.length).toBeGreaterThanOrEqual(optimal(words));
            expect(final?.["containsAll"]).toBe(true);
        });
    }

    it("is optimal when no word contains another", () => {
        for (const words of [["AB", "BC"], ["AB", "BA"], ["ABCD", "CDEF", "EFGH"]]) {
            const frames = [...mod.run({ words })];
            const result = String(frames[frames.length - 1]?.meta["result"] ?? "");
            expect(result.length).toBe(optimal(words));
        }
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
