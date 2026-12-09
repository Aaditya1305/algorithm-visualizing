/** Correctness against pairwise order checks, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./order-preserving-matching";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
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
    });
}

function compare(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
}

function isOrderIsomorphic(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < a.length; j += 1) {
            if (compare(a[i]!, a[j]!) !== compare(b[i]!, b[j]!)) return false;
        }
    }
    return true;
}

function brute(text: string, pattern: string): number[] {
    if (pattern.length === 0) return [];
    const hits: number[] = [];
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        if (isOrderIsomorphic(text.slice(i, i + pattern.length), pattern)) hits.push(i);
    }
    return hits;
}

function finalMatches(frames: VisualFrame[]): number[] {
    return frames[frames.length - 1]!.meta["matches"] as number[];
}

describe("Order-Preserving Matching", () => {
    it("agrees with pairwise order checks on every binary text and pattern", () => {
        const alphabet = ["A", "B"];
        const texts: string[] = [];
        for (let mask = 0; mask < 16; mask += 1) {
            let text = "";
            for (let bit = 0; bit < 4; bit += 1) text += alphabet[(mask >> bit) & 1];
            texts.push(text);
        }
        const patterns: string[] = ["", "A", "B", "AA", "AB", "BA", "BB", "ABA", "ABB", "BAB"];
        for (const text of texts) {
            for (const pattern of patterns) {
                const frames = [...mod.run({ text, pattern })];
                checkFrames(frames);
                expect(finalMatches(frames)).toEqual(brute(text, pattern));
            }
        }
    });

    it("handles ties and longer texts", () => {
        const cases: Array<[string, string]> = [
            ["112233", "AAB"],
            ["332211", "ABC"],
            ["123123", "ABC"],
            ["221331", "ABA"],
            ["55555", "AAA"],
        ];
        for (const [text, pattern] of cases) {
            const frames = [...mod.run({ text, pattern })];
            checkFrames(frames);
            expect(finalMatches(frames)).toEqual(brute(text, pattern));
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
