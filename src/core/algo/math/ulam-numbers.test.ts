/** Independent oracle, frame shape, determinism, and termination for Ulam Numbers. */
import { describe, expect, it } from "vitest";
import mod from "./ulam-numbers";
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

// Independent oracle: incremental map of pairwise sums instead of the O(n^2) recount.
function oracle(count: number): number[] {
    const seq = [1, 2];
    const sums = new Map<number, number>([[3, 1]]);
    while (seq.length < count) {
        let candidate = (seq[seq.length - 1] as number) + 1;
        while ((sums.get(candidate) ?? 0) !== 1) candidate += 1;
        seq.push(candidate);
        for (const value of seq.slice(0, -1)) {
            const total = value + candidate;
            sums.set(total, (sums.get(total) ?? 0) + 1);
        }
    }
    return seq;
}

// Second, dumber oracle: recount every pair from scratch.
function brute(count: number): number[] {
    const seq = [1, 2];
    let candidate = 3;
    while (seq.length < count) {
        let ways = 0;
        for (let j = 0; j < seq.length; j += 1) {
            for (let k = j + 1; k < seq.length; k += 1) {
                if ((seq[j] as number) + (seq[k] as number) === candidate) ways += 1;
            }
        }
        if (ways === 1) seq.push(candidate);
        candidate += 1;
    }
    return seq;
}

function terms(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["ulam"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

const KNOWN = [1, 2, 3, 4, 6, 8, 11, 13, 16, 18, 26, 28];

describe("Ulam Numbers", () => {
    it("reproduces the known prefix", () => {
        expect(terms({ terms: 12 })).toEqual(KNOWN);
    });

    for (const count of [2, 5, 12, 20, 30]) {
        it(`agrees with both oracles for ${count} terms`, () => {
            const result = terms({ terms: count });
            expect(result).toEqual(oracle(count));
            expect(result).toEqual(brute(count));
        });
    }

    it("every member after 2 has exactly one pairwise representation", () => {
        const seq = terms({ terms: 20 });
        for (let index = 2; index < seq.length; index += 1) {
            const candidate = seq[index] as number;
            let ways = 0;
            for (let j = 0; j < index; j += 1) {
                for (let k = j + 1; k < index; k += 1) {
                    if ((seq[j] as number) + (seq[k] as number) === candidate) ways += 1;
                }
            }
            expect(ways).toBe(1);
        }
    });

    it("is strictly increasing", () => {
        const seq = terms({ terms: 25 });
        for (let i = 1; i < seq.length; i += 1) expect(seq[i]).toBeGreaterThan(seq[i - 1] as number);
    });

    it("clamps the requested count into a safe range", () => {
        expect(terms({ terms: 0 })).toEqual([1, 2]);
        expect(terms({}).length).toBe(12);
        expect(terms({ terms: 1000 }).length).toBe(30);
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
