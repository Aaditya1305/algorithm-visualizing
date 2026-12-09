/** Brute-force collision check, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./taxicab-numbers";
import type { VisualFrame } from "@/types";

interface Taxicab {
    value: number;
    pairs: [number, number][];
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
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function reference(limit: number): number[] {
    const pairs = new Map<number, [number, number][]>();
    for (let a = 1; a <= limit; a += 1) {
        for (let b = a; b <= limit; b += 1) {
            const sum = a ** 3 + b ** 3;
            const list = pairs.get(sum) ?? [];
            list.push([a, b]);
            pairs.set(sum, list);
        }
    }
    return [...pairs.entries()]
        .filter(([, list]) => list.length >= 2)
        .map(([sum]) => sum)
        .sort((left, right) => left - right);
}

describe("Taxicab Numbers", () => {
    for (const limit of [12, 20, 6]) {
        it(`finds the colliding cube sums up to ${limit}`, () => {
            const expected = reference(limit);
            const frames = [...mod.run({ limit })];
            checkFrames(frames, expected.length > 0);
            const reported = frames[frames.length - 1]?.meta["taxicabs"] as unknown as Taxicab[];
            expect(reported.map((entry) => entry.value).sort((a, b) => a - b)).toEqual(expected);
            for (const entry of reported) {
                expect(entry.pairs.length).toBeGreaterThanOrEqual(2);
                const distinct = new Set(entry.pairs.map(([a, b]) => `${a},${b}`));
                expect(distinct.size).toBe(entry.pairs.length);
                for (const [a, b] of entry.pairs) expect(a ** 3 + b ** 3).toBe(entry.value);
            }
        });
    }

    it("finds 1729 = 1^3 + 12^3 = 9^3 + 10^3 first", () => {
        const frames = [...mod.run({ limit: 12 })];
        const reported = frames[frames.length - 1]?.meta["taxicabs"] as unknown as Taxicab[];
        expect(reported[0]?.value).toBe(1729);
        expect(reported[0]?.pairs).toEqual([[1, 12], [9, 10]]);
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
