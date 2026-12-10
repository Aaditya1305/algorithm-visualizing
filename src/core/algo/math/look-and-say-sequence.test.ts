/** Independent oracle, frame shape, determinism, and termination for Look-and-Say. */
import { describe, expect, it } from "vitest";
import mod from "./look-and-say-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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
        frame.entities.forEach((entity) => {
            expect(entity.id).toBeTruthy();
            expect(entity.type).toBe("cell");
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

// Independent oracle: describe runs with a plain loop over characters.
function describeTerm(term: string): string {
    const chars = [...term];
    let out = "";
    for (let i = 0; i < chars.length; ) {
        const digit = chars[i];
        let j = i;
        while (j < chars.length && chars[j] === digit) j += 1;
        out += String(j - i) + digit;
        i = j;
    }
    return out;
}

function oracle(count: number): string[] {
    const terms = ["1"];
    while (terms.length < count) terms.push(describeTerm(terms[terms.length - 1] as string));
    return terms;
}

function lastTerms(input: unknown): string[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["terms"];
    return Array.isArray(raw) ? raw.map((value) => String(value)) : [];
}

describe("Look-and-Say Sequence", () => {
    for (const count of [1, 2, 5, 6, 8, 10]) {
        it(`matches the oracle for ${count} terms`, () => {
            expect(lastTerms({ terms: count })).toEqual(oracle(count));
        });
    }

    it("every term after the first describes its predecessor", () => {
        const terms = lastTerms({ terms: 9 });
        for (let i = 1; i < terms.length; i += 1) {
            expect(terms[i]).toBe(describeTerm(terms[i - 1] as string));
        }
    });

    it("uses only the digits 1, 2 and 3 after the seed", () => {
        const terms = lastTerms({ terms: 8 });
        for (const term of terms.slice(1)) expect(term).toMatch(/^[123]+$/);
    });

    it("clamps the requested count into a safe range", () => {
        expect(lastTerms({ terms: 0 }).length).toBe(1);
        expect(lastTerms({}).length).toBe(6);
        expect(lastTerms({ terms: 1000 }).length).toBe(10);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
