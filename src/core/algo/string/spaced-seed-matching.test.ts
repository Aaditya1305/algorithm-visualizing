/** Correctness, frame shape, termination, and determinism for spaced-seed matching. */
import { describe, expect, it } from "vitest";
import mod from "./spaced-seed-matching";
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

function brute(text: string, pattern: string): number[] {
    if (pattern.length === 0) return [];
    const hits: number[] = [];
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        if (text.startsWith(pattern, i)) hits.push(i);
    }
    return hits;
}

function finalHits(frames: VisualFrame[]): number[] {
    return frames[frames.length - 1]!.meta["hits"] as number[];
}

describe("Spaced-Seed Matching", () => {
    const cases: Array<{ text: string; pattern: string; seed: string }> = [
        { text: "GACATACGT", pattern: "ACGT", seed: "11" },
        { text: "AAAAAAAA", pattern: "AAA", seed: "101" },
        { text: "ACGTACGT", pattern: "ACGT", seed: "" },
        { text: "ACGTACGT", pattern: "ACGT", seed: "1111" },
        { text: "TTTTTTT", pattern: "ACGT", seed: "11" },
        { text: "ABABABAB", pattern: "AB", seed: "1" },
        { text: "", pattern: "A", seed: "1" },
        { text: "ABC", pattern: "", seed: "1" },
        { text: "ABC", pattern: "ABCD", seed: "11" },
    ];

    for (const input of cases) {
        it(`finds the same hits as brute force for ${JSON.stringify(input)}`, () => {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            expect(finalHits(frames)).toEqual(brute(input.text, input.pattern));
        });
    }

    it("reports the same hits for every seed on the same text and pattern", () => {
        const text = "GACATACGTACGT";
        const pattern = "ACGT";
        const expected = brute(text, pattern);
        for (const seed of ["", "1", "11", "101", "1111", "0000"]) {
            const frames = [...mod.run({ text, pattern, seed })];
            expect(finalHits(frames)).toEqual(expected);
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
