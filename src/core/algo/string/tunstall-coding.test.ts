/** tunstall-coding.test.ts - Prefix-code, round-trip, frame shape, and termination checks. */
import { describe, expect, it } from "vitest";
import mod from "./tunstall-coding";
import type { VisualFrame } from "@/types";

interface Entry {
    phrase: string;
    code: string;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const pc = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(pc);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("Tunstall coding", () => {
    const cases: Array<[string, number]> = [
        ["ababbaabab", 3],
        ["mississippi", 4],
        ["aaaa", 2],
        ["abcabcabc", 2],
        ["", 3],
    ];

    for (const [text, bits] of cases) {
        it(`builds a prefix-free fixed-width code for ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text, bits })];
            checkFrames(frames);
            const final = frames[frames.length - 1].meta;
            const dictionary = final["dictionary"] as unknown as Entry[];
            const width = Number(final["width"]);
            const encoded = String(final["encoded"]);

            expect(dictionary.length).toBeGreaterThan(0);
            expect(new Set(dictionary.map((entry) => entry.code)).size).toBe(dictionary.length);
            for (const entry of dictionary) {
                expect(entry.code.length).toBe(width);
                expect(entry.phrase.length).toBeGreaterThan(0);
            }
            for (const a of dictionary) {
                for (const b of dictionary) {
                    if (a === b) continue;
                    expect(a.phrase.startsWith(b.phrase)).toBe(false);
                }
            }

            expect(encoded.length % width).toBe(0);
            let decoded = "";
            for (let i = 0; i < encoded.length; i += width) {
                const code = encoded.slice(i, i + width);
                const entry = dictionary.find((candidate) => candidate.code === code);
                expect(entry).toBeDefined();
                decoded += entry?.phrase ?? "";
            }
            expect(text.startsWith(decoded)).toBe(true);
            expect(decoded.length).toBeLessThanOrEqual(text.length);
        });
    }

    it("references every pseudocode line on the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
