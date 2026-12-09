/**
 * permutation-inversions-dp.test.ts – Brute-force permutation tally, frame
 * shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./permutation-inversions-dp";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Enumerate every permutation and tally inversion counts. */
function brute(n: number): number[] {
    const maxInversions = (n * (n - 1)) / 2;
    const counts = new Array<number>(maxInversions + 1).fill(0);
    const perm: number[] = [];
    const used = new Array<boolean>(n + 1).fill(false);

    const walk = (): void => {
        if (perm.length === n) {
            let inversions = 0;
            for (let i = 0; i < perm.length; i += 1) {
                for (let j = i + 1; j < perm.length; j += 1) {
                    if ((perm[i] as number) > (perm[j] as number)) {
                        inversions += 1;
                    }
                }
            }
            counts[inversions] = (counts[inversions] ?? 0) + 1;
            return;
        }
        for (let value = 1; value <= n; value += 1) {
            if (used[value]) {
                continue;
            }
            used[value] = true;
            perm.push(value);
            walk();
            perm.pop();
            used[value] = false;
        }
    };

    walk();
    return counts;
}

function finalWays(n: number, k: number): number {
    const frames = collect({ n, k });
    return Number(frames[frames.length - 1]?.meta["ways"]);
}

describe("PermutationInversionsDp", () => {
    it("matches brute-force permutation tallies for n = 0..6", () => {
        for (let n = 0; n <= 6; n += 1) {
            const expected = brute(n);
            for (let k = 0; k < expected.length; k += 1) {
                expect(finalWays(n, k)).toBe(expected[k]);
            }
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
        expect(frames[frames.length - 1]?.meta["ways"]).toBeTypeOf("number");
    });

    it("is deterministic across repeated runs", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
