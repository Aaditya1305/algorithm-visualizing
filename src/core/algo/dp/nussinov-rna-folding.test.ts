/**
 * nussinov-rna-folding.test.ts – Brute-force non-crossing pairing cross-check,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./nussinov-rna-folding";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function canPair(a: string, b: string): boolean {
    const complement: Record<string, string> = { A: "U", U: "A", G: "C", C: "G" };
    if (complement[a] === b) {
        return true;
    }
    return (a === "G" && b === "U") || (a === "U" && b === "G");
}

/** Exhaustively pair base i with every compatible partner or leave it alone. */
function brute(sequence: string): number {
    const memo = new Map<string, number>();
    const solve = (i: number, j: number): number => {
        if (i >= j) {
            return 0;
        }
        const key = `${i},${j}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let best = solve(i + 1, j);
        for (let k = i + 1; k <= j; k += 1) {
            if (canPair(sequence[i] as string, sequence[k] as string)) {
                best = Math.max(best, 1 + solve(i + 1, k - 1) + solve(k + 1, j));
            }
        }
        memo.set(key, best);
        return best;
    };
    return solve(0, sequence.length - 1);
}

function finalPairs(sequence: string): number {
    const frames = collect({ sequence });
    const last = frames[frames.length - 1];
    return Number(last?.meta["pairs"]);
}

describe("NussinovRnaFolding", () => {
    it("matches exhaustive non-crossing pairing on small strands", () => {
        for (const sequence of ["", "A", "AU", "GCACGU", "GGGAAAUCC", "ACGUAUGCA"]) {
            expect(finalPairs(sequence)).toBe(brute(sequence));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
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
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["pairs"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
