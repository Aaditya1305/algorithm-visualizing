/** Greedy-reference check, tiling properties, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./maximum-matching-segmentation";
import type { VisualFrame } from "@/types";

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(text: string, dictionary: string[]): string[] {
    const known = new Set(dictionary);
    const longest = dictionary.reduce((best, word) => Math.max(best, word.length), 0);
    const out: string[] = [];
    let position = 0;
    while (position < text.length) {
        let word = "";
        for (let length = Math.min(longest, text.length - position); length >= 1; length -= 1) {
            const piece = text.slice(position, position + length);
            if (known.has(piece)) {
                word = piece;
                break;
            }
        }
        if (word.length > 0) {
            out.push(word);
            position += word.length;
        } else {
            out.push(text[position] ?? "");
            position += 1;
        }
    }
    return out;
}

function segments(input: unknown): string[] {
    const list = frames(input);
    return (list[list.length - 1]?.meta["segments"] as string[]) ?? [];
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

describe("Maximum Matching Segmentation", () => {
    const cases: Array<{ text: string; dictionary: string[] }> = [
        { text: "wearelearningalgorithms.", dictionary: ["we", "are", "learn", "learning", "algorithms", "algorithm", "s"] },
        { text: "abcabcabc", dictionary: ["abc", "ab", "ca", "bc"] },
        { text: "zzzz", dictionary: ["a", "b"] },
        { text: "fastapi", dictionary: ["fast", "api", "fa", "st"] },
    ];

    for (const { text, dictionary } of cases) {
        it(`segments "${text}" like the greedy reference`, () => {
            expect(segments({ text, dictionary })).toEqual(reference(text, dictionary));
        });
    }

    it("tiles the text and every long segment is a maximal dictionary match", () => {
        for (const { text, dictionary } of cases) {
            const parts = segments({ text, dictionary });
            expect(parts.join("")).toBe(text);
            const known = new Set(dictionary);
            let start = 0;
            for (const part of parts) {
                if (part.length > 1) {
                    expect(known.has(part)).toBe(true);
                    for (let length = part.length + 1; start + length <= text.length; length += 1) {
                        expect(known.has(text.slice(start, start + length))).toBe(false);
                    }
                }
                start += part.length;
            }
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
