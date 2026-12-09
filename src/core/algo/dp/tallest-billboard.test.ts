/**
 * tallest-billboard.test.ts – Exhaustive placement cross-check, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tallest-billboard";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Try every rod on the left, right, or unused (3^n placements). */
function brute(rods: number[]): number {
    let best = 0;
    const n = rods.length;
    const assignments = 3 ** n;
    for (let code = 0; code < assignments; code += 1) {
        let left = 0;
        let right = 0;
        let rest = code;
        for (let i = 0; i < n; i += 1) {
            const side = rest % 3;
            rest = Math.floor(rest / 3);
            if (side === 1) {
                left += rods[i] as number;
            } else if (side === 2) {
                right += rods[i] as number;
            }
        }
        if (left === right) {
            best = Math.max(best, left);
        }
    }
    return best;
}

function finalHeight(rods: number[]): number {
    const frames = collect({ rods });
    const last = frames[frames.length - 1];
    return Number(last?.meta["height"]);
}

describe("TallestBillboard", () => {
    it("matches exhaustive placement on small rod sets", () => {
        for (const rods of [[], [5], [1, 2], [2, 2, 3], [3, 4, 5, 6], [1, 1, 1, 1, 1], [4, 7, 9, 2]]) {
            expect(finalHeight(rods)).toBe(brute(rods));
        }
    });

    it("emits well-formed grid frames with in-range code lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
        // Every pseudocode line is exercised at least once.
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates after a finite number of frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["height"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
