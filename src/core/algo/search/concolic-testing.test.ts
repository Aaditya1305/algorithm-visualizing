/**
 * concolic-testing.test.ts – Target validity tests.
 *
 * The oracle enumerates the whole 8×8 input domain with the program's concrete
 * predicate. A reported input must be one of the target inputs, and the
 * exploration must be deterministic and finite.
 */

import { describe, expect, it } from "vitest";
import concolicTesting from "./concolic-testing";

function drain(input: unknown) {
    return [...concolicTesting.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function reachesTarget(x: number, y: number): boolean {
    if (x < 4) {
        return y === 2;
    }
    return x + y === 10;
}

function allTargets(): Array<{ x: number; y: number }> {
    const result: Array<{ x: number; y: number }> = [];
    for (let x = 0; x < 8; x += 1) {
        for (let y = 0; y < 8; y += 1) {
            if (reachesTarget(x, y)) {
                result.push({ x, y });
            }
        }
    }
    return result;
}

describe("ConcolicTesting", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(concolicTesting.defaultInput);
        const pseudo = concolicTesting.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(concolicTesting.defaultInput);
        const second = drain(concolicTesting.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("reports an input that really reaches the target", () => {
        const targets = allTargets();
        expect(targets.length).toBeGreaterThan(0);

        const meta = drain(concolicTesting.defaultInput).at(-1)?.meta ?? {};
        const found = String(meta.found ?? "none");
        expect(found).not.toBe("none");

        const [x, y] = found.split(",").map(Number) as [number, number];
        expect(reachesTarget(x, y)).toBe(true);
        expect(targets).toContainEqual({ x, y });
    });

    it("explores a bounded number of concrete runs", () => {
        const meta = drain(concolicTesting.defaultInput).at(-1)?.meta ?? {};
        expect(meta.explored as number).toBeLessThanOrEqual(8);
    });
});
