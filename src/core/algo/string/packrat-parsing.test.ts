/** Brute-force PEG acceptance check, memoization, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./packrat-parsing";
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

/** The grammar S <- A S / A with A <- 'a' / 'x' accepts any nonempty a/x string. */
function accepts(text: string): boolean {
    return text.length > 0 && [...text].every((char) => char === "a" || char === "x");
}

describe("Packrat Parsing", () => {
    const cases = ["", "a", "x", "ax", "xa", "axa", "xxaa", "ab", "aab", "xay", "aaaa"];
    for (const text of cases) {
        it(`accepts ${JSON.stringify(text)} exactly when the grammar does`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, accepts(text));
            expect(frames[frames.length - 1]?.meta["accept"]).toBe(accepts(text));
        });
    }

    it("reuses memoized results instead of recomputing", () => {
        const frames = [...mod.run({ text: "axa" })];
        const hits = frames.filter((frame) => frame.codeLineNumber === 2);
        expect(hits.length).toBeGreaterThan(0);
    });

    it("memo table stays bounded by positions times rules", () => {
        const text = "axaxax";
        const frames = [...mod.run({ text })];
        const memo = frames[frames.length - 1]?.meta["memo"] as string[];
        expect(memo.length).toBeLessThanOrEqual((text.length + 1) * 2);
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
