/** Independent oracle, frame shape, determinism, and termination for Euclidean Rhythm. */
import { describe, expect, it } from "vitest";
import mod from "./euclidean-rhythm";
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

// Independent oracle: Bresenham accumulator instead of the floor-difference formula.
function oracle(onsets: number, steps: number): number[] {
    const pattern: number[] = [];
    let accumulator = 0;
    for (let i = 0; i < steps; i += 1) {
        accumulator += onsets;
        if (accumulator >= steps) {
            accumulator -= steps;
            pattern.push(1);
        } else {
            pattern.push(0);
        }
    }
    return pattern;
}

function pattern(input: unknown): number[] {
    const frames = [...mod.run(input)];
    const raw = frames[frames.length - 1]?.meta["pattern"];
    return Array.isArray(raw) ? raw.map((value) => Number(value)) : [];
}

function gaps(p: number[]): number[] {
    const positions = p.map((value, index) => (value === 1 ? index : -1)).filter((index) => index >= 0);
    if (positions.length === 0) return [];
    const out: number[] = [];
    for (let i = 0; i < positions.length; i += 1) {
        const current = positions[i] as number;
        const next = i + 1 < positions.length ? (positions[i + 1] as number) : (positions[0] as number) + p.length;
        out.push(next - current);
    }
    return out;
}

describe("Euclidean Rhythm", () => {
    it("produces the classic E(3, 8) pattern", () => {
        expect(pattern({ onsets: 3, steps: 8 })).toEqual([0, 0, 1, 0, 0, 1, 0, 1]);
    });

    for (const [k, n] of [[1, 4], [2, 5], [3, 8], [5, 8], [5, 13], [7, 16], [0, 6], [4, 4]]) {
        it(`matches the Bresenham oracle for k=${k}, n=${n}`, () => {
            expect(pattern({ onsets: k, steps: n })).toEqual(oracle(k as number, n as number));
        });
    }

    it("places exactly k onsets with maximally even gaps", () => {
        for (const [k, n] of [[3, 8], [5, 13], [7, 16], [2, 7], [9, 20]]) {
            const p = pattern({ onsets: k, steps: n });
            expect(p.length).toBe(n);
            expect(p.filter((value) => value === 1).length).toBe(k);
            const g = gaps(p);
            if (g.length > 0) expect(Math.max(...g) - Math.min(...g)).toBeLessThanOrEqual(1);
        }
    });

    it("clamps the request into a safe range", () => {
        expect(pattern({ onsets: 5, steps: 0 }).length).toBe(1);
        expect(pattern({ onsets: 100, steps: 6 })).toEqual([1, 1, 1, 1, 1, 1]);
        expect(pattern({ onsets: -3, steps: 6 })).toEqual([0, 0, 0, 0, 0, 0]);
        expect(pattern({}).length).toBe(8);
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
