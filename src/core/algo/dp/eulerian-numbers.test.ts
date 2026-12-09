/**
 * eulerian-numbers.test.ts – Brute-force permutation cross-check, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./eulerian-numbers";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Enumerate every permutation and tally descents. */
function brute(n: number): number[] {
    const counts = new Array<number>(Math.max(1, n)).fill(0);
    const perm: number[] = [];
    const used = new Array<boolean>(n + 1).fill(false);

    const walk = (): void => {
        if (perm.length === n) {
            let descents = 0;
            for (let i = 0; i + 1 < perm.length; i += 1) {
                if ((perm[i] as number) > (perm[i + 1] as number)) {
                    descents += 1;
                }
            }
            counts[descents] = (counts[descents] ?? 0) + 1;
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

function finalRow(n: number): number[] {
    const frames = collect({ n });
    return (frames[frames.length - 1]?.meta["row"] as number[]) ?? [];
}

describe("EulerianNumbers", () => {
    it("matches brute-force permutation counts for n = 1..6", () => {
        for (let n = 1; n <= 6; n += 1) {
            expect(finalRow(n)).toEqual(brute(n));
        }
    });

    it("each row sums to n!", () => {
        for (let n = 1; n <= 6; n += 1) {
            const frames = collect({ n });
            const total = Number(frames[frames.length - 1]?.meta["total"]);
            let factorial = 1;
            for (let i = 2; i <= n; i += 1) {
                factorial *= i;
            }
            expect(total).toBe(factorial);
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

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first).toEqual(second);
    });
});
