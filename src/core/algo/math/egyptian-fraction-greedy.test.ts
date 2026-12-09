/** Exact-sum cross-check, denominator growth, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./egyptian-fraction-greedy";
import type { VisualFrame } from "@/types";

function gcd(a: bigint, b: bigint): bigint {
    while (b > 0n) [a, b] = [b, a % b];
    return a;
}

function sumEquals(terms: bigint[], numerator: bigint, denominator: bigint): boolean {
    let n = 0n;
    let d = 1n;
    for (const t of terms) {
        n = n * t + d;
        d *= t;
    }
    const g = gcd(n, d) || 1n;
    const g2 = gcd(numerator, denominator) || 1n;
    return n / g === numerator / g2 && d / g === denominator / g2;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.edges).toEqual([]);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("EgyptianFractionGreedy", () => {
    const cases: Array<[number, number]> = [
        [4, 13],
        [5, 6],
        [1, 2],
        [2, 3],
        [7, 15],
        [3, 7],
        [0, 5],
    ];

    for (const [n, d] of cases) {
        it(`expands ${n}/${d} exactly`, () => {
            const frames = [...mod.run({ numerator: n, denominator: d })];
            checkFrames(frames);
            const last = frames.at(-1)!;
            expect(last.meta["exact"]).toBe(true);
            const terms = (last.meta["terms"] as string[]).map(BigInt);
            expect(sumEquals(terms, BigInt(n), BigInt(d))).toBe(true);
            for (let i = 1; i < terms.length; i += 1) expect(terms[i]!).toBeGreaterThan(terms[i - 1]!);
        });
    }

    it("matches the classic 4/13 expansion", () => {
        const terms = [...mod.run({ numerator: 4, denominator: 13 })].at(-1)!.meta["terms"];
        expect(terms).toEqual(["4", "18", "468"]);
    });

    it("rejects a non-positive denominator with a single frame", () => {
        const frames = [...mod.run({ numerator: 1, denominator: 0 })];
        expect(frames.length).toBe(1);
        expect(frames[0]!.meta["exact"]).toBe(false);
    });

    it("rejects an improper fraction with a single frame", () => {
        const frames = [...mod.run({ numerator: 9, denominator: 4 })];
        expect(frames.length).toBe(1);
        expect(frames[0]!.meta["exact"]).toBe(false);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        [...generator];
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const a = [...mod.run({ numerator: 3, denominator: 7 })].map((f) => f.description);
        const b = [...mod.run({ numerator: 3, denominator: 7 })].map((f) => f.description);
        expect(a).toEqual(b);
    });
});
