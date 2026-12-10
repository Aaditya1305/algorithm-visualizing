/**
 * quine-mccluskey.test.ts – Exhaustive cube and cover tests.
 *
 * The oracle enumerates every ternary cube, keeps the prime implicants, and
 * finds the minimum cover by trying subsets in increasing size. The module's
 * terms must be prime, minimal, and compute the original function.
 */

import { describe, expect, it } from "vitest";
import quineMcCluskey from "./quine-mccluskey";

function drain(input: unknown) {
    return [...quineMcCluskey.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

function cubeCovers(cube: string, assignment: number, variables: number): boolean {
    for (let i = 0; i < variables; i += 1) {
        const bit = (assignment >> (variables - 1 - i)) & 1;
        if (cube[i] !== "-" && Number(cube[i]) !== bit) {
            return false;
        }
    }
    return true;
}

function allCubes(variables: number): string[] {
    const result: string[] = [];
    const total = 3 ** variables;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        let cube = "";
        for (let i = 0; i < variables; i += 1) {
            const digit = rest % 3;
            rest = Math.floor(rest / 3);
            cube = (digit === 0 ? "0" : digit === 1 ? "1" : "-") + cube;
        }
        result.push(cube);
    }
    return result;
}

function oraclePrimes(minterms: number[], variables: number): string[] {
    const set = new Set(minterms);
    const cubes = allCubes(variables);
    const implicant = (cube: string): boolean => {
        let any = false;
        for (let a = 0; a < 1 << variables; a += 1) {
            if (cubeCovers(cube, a, variables)) {
                if (!set.has(a)) {
                    return false;
                }
                any = true;
            }
        }
        return any;
    };
    return cubes.filter((cube) => {
        if (!implicant(cube)) {
            return false;
        }
        for (let i = 0; i < variables; i += 1) {
            if (cube[i] !== "-") {
                const bigger = `${cube.slice(0, i)}-${cube.slice(i + 1)}`;
                if (implicant(bigger)) {
                    return false;
                }
            }
        }
        return true;
    });
}

function minimumCoverSize(primes: string[], minterms: number[], variables: number): number {
    for (let size = 0; size <= primes.length; size += 1) {
        for (let mask = 0; mask < 1 << primes.length; mask += 1) {
            if (popcount(mask) !== size) {
                continue;
            }
            const chosen = primes.filter((_, index) => ((mask >> index) & 1) === 1);
            if (minterms.every((m) => chosen.some((cube) => cubeCovers(cube, m, variables)))) {
                return size;
            }
        }
    }
    return primes.length;
}

function popcount(value: number): number {
    let count = 0;
    while (value) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

describe("QuineMcCluskey", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(quineMcCluskey.defaultInput);
        const pseudo = quineMcCluskey.pseudocode ?? [];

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
        const first = drain(quineMcCluskey.defaultInput);
        const second = drain(quineMcCluskey.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("returns a minimal sum of prime implicants that computes the function", () => {
        const cases: Array<{ minterms: number[]; variables: number }> = [
            { minterms: [0, 1, 2, 5, 6, 7], variables: 3 },
            { minterms: [0], variables: 2 },
            { minterms: [], variables: 3 },
            { minterms: [0, 1, 2, 3, 4, 5, 6, 7], variables: 3 },
            { minterms: [0, 1, 2, 5, 6, 7, 8, 9, 10, 13, 14, 15], variables: 4 },
        ];

        for (const { minterms, variables } of cases) {
            const frames = drain({ minterms, variables });
            const meta = frames.at(-1)?.meta ?? {};
            const terms = (meta.terms as string[] | undefined) ?? [];
            const expression = String(meta.expression ?? "");

            const primes = oraclePrimes(minterms, variables);
            for (const term of terms) {
                expect(primes).toContain(term);
            }

            const expectedSize = minimumCoverSize(primes, minterms, variables);
            expect(terms.length).toBe(expectedSize);

            if (minterms.length === 0) {
                expect(expression).toBe("0");
            }

            for (let assignment = 0; assignment < 1 << variables; assignment += 1) {
                const expected = minterms.includes(assignment);
                const actual = terms.some((cube) => cubeCovers(cube, assignment, variables));
                expect(actual).toBe(expected);
            }
        }
    });
});
