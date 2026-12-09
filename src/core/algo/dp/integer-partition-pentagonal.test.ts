/**
 * integer-partition-pentagonal.test.ts – Brute-force partition enumeration,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./integer-partition-pentagonal";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Count partitions by choosing the largest part allowed at each step. */
function brute(n: number): number {
    const memo = new Map<string, number>();
    const count = (remaining: number, largest: number): number => {
        if (remaining === 0) {
            return 1;
        }
        const key = `${remaining},${largest}`;
        const cached = memo.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let total = 0;
        for (let part = Math.min(remaining, largest); part >= 1; part -= 1) {
            total += count(remaining - part, part);
        }
        memo.set(key, total);
        return total;
    };
    return count(n, n);
}

function finalCount(n: number): number {
    const frames = collect({ n });
    return Number(frames[frames.length - 1]?.meta["partitions"]);
}

describe("IntegerPartitionPentagonal", () => {
    it("matches brute-force partition enumeration for n = 0..18", () => {
        for (let n = 0; n <= 18; n += 1) {
            expect(finalCount(n)).toBe(brute(n));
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
        expect(frames[frames.length - 1]?.meta["partitions"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
