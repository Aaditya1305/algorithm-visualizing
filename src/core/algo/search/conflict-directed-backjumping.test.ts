/**
 * conflict-directed-backjumping.test.ts – Brute-force cross-check and frame checks.
 *
 * The generator's reported solution is validated against the constraint
 * definition, and solvability is compared with exhaustive enumeration.
 */

import { describe, expect, it } from "vitest";
import mod from "./conflict-directed-backjumping";

const VARS = ["A", "B", "C"];
const CONSTRAINTS: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
];

function satisfies(assign: Record<string, number>): boolean {
    return CONSTRAINTS.every(([a, b]) => assign[a] !== assign[b]);
}

function bruteForce(domains: Record<string, number[]>): Record<string, number> | null {
    const [a, b, c] = VARS.map((v) => domains[v] ?? []);
    for (const va of a ?? [])
        for (const vb of b ?? [])
            for (const vc of c ?? []) {
                const candidate = { A: va, B: vb, C: vc };
                if (satisfies(candidate)) return candidate;
            }
    return null;
}

function finalSolution(frames: ReturnType<typeof collect>): Record<string, number> | null {
    const last = frames[frames.length - 1];
    if (!last || !last.description.startsWith("Solution")) return null;
    const solution: Record<string, number> = {};
    for (const entity of last.entities) {
        const variable = String(entity.metadata.variable);
        solution[variable] = Number(entity.metadata.value);
    }
    return solution;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("Conflict-Directed Backjumping", () => {
    const cases: Array<Record<string, number[]>> = [
        { A: [1, 2], B: [1, 2], C: [1, 2] },
        { A: [1], B: [1], C: [1] },
        { A: [1, 2, 3], B: [1, 2], C: [2, 3] },
    ];

    it("agrees with brute force on solvability and returns a valid assignment", () => {
        for (const domains of cases) {
            const frames = collect({ domains });
            const expected = bruteForce(domains);
            const solution = finalSolution(frames);
            if (expected === null) {
                expect(solution).toBeNull();
            } else {
                expect(solution).not.toBeNull();
                expect(satisfies(solution as Record<string, number>)).toBe(true);
            }
        }
    });

    it("emits well-shaped frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(3);
            expect(frame.description.length).toBeGreaterThan(0);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata.variable).toBe("string");
            }
        }
    });

    it("actually performs a backjump on the default input", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.some((f) => f.description.includes("backjump"))).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput).map((f) => f.description);
        const second = collect(mod.defaultInput).map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
    });
});
