/**
 * entringer-alternating-permutations.test.ts - Brute-force permutation check,
 * frame shape, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./entringer-alternating-permutations";

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Count down-up permutations of length m by enumerating every ordering. */
function bruteForce(m: number): number {
    const used = new Array<boolean>(m).fill(false);
    const perm: number[] = [];
    let count = 0;
    const walk = (): void => {
        if (perm.length === m) {
            let ok = true;
            for (let i = 0; i + 1 < m; i += 1) {
                const a = perm[i] ?? 0;
                const b = perm[i + 1] ?? 0;
                if (i % 2 === 0 ? a <= b : a >= b) {
                    ok = false;
                    break;
                }
            }
            if (ok) count += 1;
            return;
        }
        for (let v = 0; v < m; v += 1) {
            if (used[v]) continue;
            used[v] = true;
            perm.push(v);
            walk();
            perm.pop();
            used[v] = false;
        }
    };
    walk();
    return count;
}

describe("Entringer Numbers", () => {
    it("matches brute-force alternating permutation counts", () => {
        const frames = collect({ n: 5 });
        const last = frames[frames.length - 1];
        expect(last?.meta.euler).toBe(bruteForce(6));

        const row = last?.meta.lastRow as number[];
        const byFirst = new Array<number>(6).fill(0);
        const used = new Array<boolean>(6).fill(false);
        const perm: number[] = [];
        const walk = (): void => {
            if (perm.length === 6) {
                for (let i = 0; i + 1 < 6; i += 1) {
                    const a = perm[i] ?? 0;
                    const b = perm[i + 1] ?? 0;
                    if (i % 2 === 0 ? a <= b : a >= b) return;
                }
                byFirst[perm[0] ?? 0] += 1;
                return;
            }
            for (let v = 0; v < 6; v += 1) {
                if (used[v]) continue;
                used[v] = true;
                perm.push(v);
                walk();
                perm.pop();
                used[v] = false;
            }
        };
        walk();
        expect(row).toEqual(byFirst);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const codeLines = mod.pseudocode ?? [];
        expect(codeLines.length).toBeGreaterThanOrEqual(5);
        expect(codeLines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(codeLines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect(used.size).toBe(codeLines.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
