/**
 * kmp-automaton-dp.test.ts – Brute-force string enumeration, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./kmp-automaton-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Enumerate all strings over the alphabet and count those avoiding pattern. */
function brute(pattern: string, length: number, alphabet: string[]): number {
    if (pattern.length === 0) {
        return 0;
    }
    let count = 0;
    const total = alphabet.length ** length;
    for (let code = 0; code < total; code += 1) {
        let value = code;
        let text = "";
        for (let i = 0; i < length; i += 1) {
            text = (alphabet[value % alphabet.length] as string) + text;
            value = Math.floor(value / alphabet.length);
        }
        if (!text.includes(pattern)) {
            count += 1;
        }
    }
    return count;
}

function finalCount(pattern: string, length: number, alphabet: string[]): number {
    const frames = collect({ pattern, length, alphabet });
    return Number(frames[frames.length - 1]?.meta["count"]);
}

describe("KmpAutomatonDp", () => {
    it("matches exhaustive string enumeration on small inputs", () => {
        const cases: Array<[string, number, string[]]> = [
            ["0", 0, ["0", "1"]],
            ["0", 4, ["0", "1"]],
            ["01", 5, ["0", "1"]],
            ["010", 6, ["0", "1"]],
            ["aba", 5, ["a", "b"]],
            ["aa", 4, ["a", "b", "c"]],
        ];
        for (const [pattern, length, alphabet] of cases) {
            expect(finalCount(pattern, length, alphabet)).toBe(
                brute(pattern, length, alphabet),
            );
        }
    });

    it("emits well-formed grid frames", () => {
        for (const frame of collect(mod.defaultInput)) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        expect(frames[frames.length - 1]?.meta["count"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
