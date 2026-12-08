/**
 * strange-printer.test.ts – Brute-force BFS over printer states, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./strange-printer";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** BFS over all reachable painted strings; each turn stamps one interval. */
function brute(text: string): number {
    const n = text.length;
    if (n === 0) {
        return 0;
    }
    const blank = ".".repeat(n);
    const characters = [...new Set(text)];
    let frontier = new Set<string>([blank]);
    const seen = new Set<string>([blank]);

    for (let turns = 1; turns <= n; turns += 1) {
        const next = new Set<string>();
        for (const state of frontier) {
            for (let left = 0; left < n; left += 1) {
                for (let right = left; right < n; right += 1) {
                    for (const character of characters) {
                        const cells = [...state];
                        for (let p = left; p <= right; p += 1) {
                            cells[p] = character;
                        }
                        const candidate = cells.join("");
                        if (candidate === text) {
                            return turns;
                        }
                        if (!seen.has(candidate)) {
                            seen.add(candidate);
                            next.add(candidate);
                        }
                    }
                }
            }
        }
        frontier = next;
    }
    return n;
}

function finalTurns(text: string): number {
    const frames = collect({ text });
    return Number(frames[frames.length - 1]?.meta["turns"]);
}

describe("StrangePrinter", () => {
    it("matches an exhaustive printer-state search on small strings", () => {
        for (const text of ["", "a", "ab", "aa", "aba", "abab", "abcba", "aabba"]) {
            expect(finalTurns(text)).toBe(brute(text));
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
        expect(frames[frames.length - 1]?.meta["turns"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
