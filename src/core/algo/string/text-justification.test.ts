/** Word-preservation and gap-balance properties, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./text-justification";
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

function wordsOf(line: string): string[] {
    return line.trim().split(/ +/).filter(Boolean);
}

function gapLengths(line: string): number[] {
    const gaps: number[] = [];
    const matches = line.match(/ +/g) ?? [];
    for (const run of matches) {
        if (run.length > 0) gaps.push(run.length);
    }
    return gaps;
}

describe("Text Justification", () => {
    const cases = [
        { text: "the quick brown fox jumps over the lazy dog", width: 16 },
        { text: "a bb ccc dddd eeeee", width: 10 },
        { text: "single", width: 8 },
        { text: "one two three", width: 7 },
    ];

    for (const input of cases) {
        it(`justifies "${input.text}" at width ${input.width}`, () => {
            const frames = [...mod.run(input)];
            checkFrames(frames, input === cases[0]);
            const lines = frames[frames.length - 1]?.meta["lines"] as string[];
            const inputWords = input.text.split(/\s+/).filter(Boolean);
            const outputWords = lines.flatMap(wordsOf);
            expect(outputWords).toEqual(inputWords);

            lines.forEach((line, index) => {
                const words = wordsOf(line);
                const fits = words.every((word) => word.length <= input.width);
                if (fits) expect(line.length).toBe(input.width);
                if (index < lines.length - 1 && words.length > 1) {
                    const gaps = gapLengths(line);
                    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(1);
                }
            });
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
