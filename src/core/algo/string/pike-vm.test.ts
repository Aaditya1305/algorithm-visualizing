/** Pike VM match existence checked against RegExp, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./pike-vm";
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

function result(input: unknown): { matched: boolean; matchEnd: number } {
    const frames = [...mod.run(input)];
    const last = frames[frames.length - 1] as VisualFrame;
    return { matched: Boolean(last.meta["matched"]), matchEnd: Number(last.meta["matchEnd"]) };
}

describe("Pike VM", () => {
    const cases: Array<[string, string]> = [
        ["a(b|c)*d", "abcbcd"],
        ["a(b|c)*d", "xyz"],
        ["ab+c", "abbc"],
        ["ab+c", "ac"],
        ["colou?r", "color"],
        [".*x.*", "axb"],
        ["a|b", "b"],
        ["(ab)+", "ababab"],
        ["z+q", "abc"],
        ["a.c", "abc"],
        ["a\\.c", "abc"],
        ["", "abc"],
        ["a*", ""],
        ["a*", "b"],
        ["(a|b)*c", "ababc"],
        ["(a|b)*c", "abab"],
        ["[", "a"],
    ];

    for (const [pattern, text] of cases) {
        it(`agrees with RegExp for /${pattern}/ on "${text}"`, () => {
            let expected = false;
            try {
                expected = new RegExp(pattern).test(text);
            } catch {
                expected = false;
            }
            const { matched } = result({ pattern, text });
            expect(matched).toBe(expected);
        });
    }

    it("reports a match end within the text", () => {
        const { matched, matchEnd } = result({ pattern: "a(b|c)*d", text: "abcbcd" });
        expect(matched).toBe(true);
        expect(matchEnd).toBeGreaterThan(0);
        expect(matchEnd).toBeLessThanOrEqual("abcbcd".length);
    });

    it("handles empty and undefined inputs", () => {
        expect(result({ pattern: "", text: "" }).matched).toBe(true);
        expect(result({}).matched).toBe(true);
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
