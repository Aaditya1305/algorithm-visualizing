/** Liang hyphenation checked against a brute-force pattern scan, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod, { PATTERNS } from "./hyphenation-liang";
import type { VisualFrame } from "@/types";

function reference(word: string): { scores: number[]; hyphens: number[] } {
    const padded = `.${word}.`;
    const scores = new Array<number>(padded.length + 1).fill(0);
    for (let start = 0; start < padded.length; start += 1) {
        for (const pattern of PATTERNS) {
            const letters = pattern.replace(/[0-9]/g, "");
            if (padded.slice(start, start + letters.length) !== letters) continue;
            let letterIndex = 0;
            for (const ch of pattern) {
                if (ch >= "0" && ch <= "9") {
                    scores[start + letterIndex] = Math.max(scores[start + letterIndex] ?? 0, Number(ch));
                } else {
                    letterIndex += 1;
                }
            }
        }
    }
    const hyphens: number[] = [];
    for (let k = 0; k + 1 < word.length; k += 1) if ((scores[k + 2] ?? 0) % 2 === 1) hyphens.push(k);
    return { scores, hyphens };
}

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        const ids = new Set<string>();
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(ids.has(entity.id)).toBe(false);
            ids.add(entity.id);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function last(input: unknown): VisualFrame {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1] as VisualFrame;
}

describe("Liang Hyphenation", () => {
    const words = ["hyphenation", "algorithm", "representation", "aaaa", "ab", "a", ""];

    for (const word of words) {
        it(`matches the brute-force scan for "${word}"`, () => {
            const frame = last({ word });
            const expected = reference(word);
            expect(frame.meta["scores"]).toEqual(expected.scores);
            expect(frame.meta["hyphens"]).toEqual(expected.hyphens);
            const result = String(frame.meta["result"] ?? "");
            expect(result.replace(/-/g, "")).toBe(word);
        });
    }

    it("places hyphens only between letters", () => {
        for (const word of words) {
            const frame = last({ word });
            const hyphens = frame.meta["hyphens"] as number[];
            for (const k of hyphens) {
                expect(k).toBeGreaterThanOrEqual(0);
                expect(k).toBeLessThan(word.length - 1);
            }
            expect(String(frame.meta["result"] ?? "")).not.toMatch(/^-|-$|--/);
        }
    });

    it("normalizes the input to lowercase letters", () => {
        expect(last({ word: "Hy-Phenation!" }).meta["result"]).toBe(last({ word: "hyphenation" }).meta["result"]);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
