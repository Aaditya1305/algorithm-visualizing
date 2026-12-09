/** Verdict checks, brute-force ambiguity soundness, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./sardinas-patterson-code-check";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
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
    });
}

function verdict(frames: VisualFrame[]): string {
    return String(frames[frames.length - 1]!.meta["verdict"]);
}

/**
 * Search for a string up to maxLen with two distinct factorizations. A capped
 * parse count per string keeps the search finite and sound for this bound.
 */
function ambiguousWithin(codes: string[], maxLen: number): boolean {
    if (codes.some((code) => code === "")) return true;
    const counts = new Map<string, number>([["", 1]]);
    const queue: string[] = [""];
    while (queue.length > 0) {
        const current = queue.shift()!;
        const count = counts.get(current) ?? 0;
        if (current.length > 0 && count > 1) return true;
        for (const code of codes) {
            const next = current + code;
            if (next.length > maxLen) continue;
            const previous = counts.get(next) ?? 0;
            counts.set(next, Math.min(2, previous + count));
            if (previous === 0) queue.push(next);
        }
    }
    return false;
}

describe("Sardinas-Patterson Code Check", () => {
    const known: Array<[string[], string]> = [
        [["0", "01", "10"], "not-ud"],
        [["0", "10", "11"], "ud"],
        [["0", "01"], "ud"],
        [["a", "ab", "ba"], "not-ud"],
        [["0", "0"], "not-ud"],
        [["0", ""], "not-ud"],
        [["00", "01", "10", "11"], "ud"],
        [["1", "10", "100"], "ud"],
        [["01", "10", "0110"], "not-ud"],
        [[], "ud"],
        [["x"], "ud"],
    ];

    for (const [code, expected] of known) {
        it(`returns ${expected} for { ${code.join(", ")} }`, () => {
            const frames = [...mod.run({ code })];
            checkFrames(frames);
            expect(verdict(frames)).toBe(expected);
        });
    }

    it("never calls a code decodable when a short ambiguity exists", () => {
        let state = 12345;
        const nextRandom = (): number => {
            state = (state * 1103515245 + 12345) % 2147483648;
            return state;
        };
        for (let trial = 0; trial < 60; trial += 1) {
            const size = 2 + (nextRandom() % 3);
            const code: string[] = [];
            for (let i = 0; i < size; i += 1) {
                const length = 1 + (nextRandom() % 3);
                let word = "";
                for (let j = 0; j < length; j += 1) word += nextRandom() % 2 === 0 ? "0" : "1";
                code.push(word);
            }
            const frames = [...mod.run({ code })];
            checkFrames(frames);
            if (ambiguousWithin(code, 14)) expect(verdict(frames)).toBe("not-ud");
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
