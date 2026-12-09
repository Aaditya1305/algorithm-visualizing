/**
 * rank-maximal-matching.test.ts - Brute-force signature check, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./rank-maximal-matching";
import type { VisualFrame } from "@/types";

interface Input {
    left?: string[];
    right?: string[];
    preferences?: Record<string, string[]>;
}

const defaults: Required<Input> = {
    left: ["a", "b", "c"],
    right: ["x", "y", "z"],
    preferences: { a: ["x", "y"], b: ["x", "z"], c: ["y", "z"] },
};

function rankOf(input: Required<Input>): Map<string, number> {
    const ranks = new Map<string, number>();
    for (const u of input.left) {
        (input.preferences[u] ?? []).forEach((v, index) => {
            if (input.right.includes(v)) ranks.set(`${u}|${v}`, index + 1);
        });
    }
    return ranks;
}

function signature(
    matching: Map<string, string>,
    ranks: Map<string, number>,
    maxRank: number,
): number[] {
    const counts = new Array<number>(maxRank).fill(0);
    for (const [u, v] of matching) {
        const rank = ranks.get(`${u}|${v}`);
        if (rank) counts[rank - 1] = (counts[rank - 1] ?? 0) + 1;
    }
    return counts;
}

function better(a: number[], b: number[]): boolean {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        if (x !== y) return x > y;
    }
    return false;
}

function bruteForce(input: Required<Input>): number[] {
    const ranks = rankOf(input);
    const maxRank = Math.max(0, ...ranks.values());
    const used = new Set<string>();
    const matching = new Map<string, string>();
    let best: number[] = new Array<number>(maxRank).fill(0);
    const recurse = (index: number): void => {
        if (index === input.left.length) {
            const candidate = signature(matching, ranks, maxRank);
            if (better(candidate, best)) best = candidate;
            return;
        }
        recurse(index + 1);
        const u = input.left[index] as string;
        for (const v of input.right) {
            if (used.has(v) || !ranks.has(`${u}|${v}`)) continue;
            used.add(v);
            matching.set(u, v);
            recurse(index + 1);
            matching.delete(u);
            used.delete(v);
        }
    };
    recurse(0);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Rank-maximal matching", () => {
    it("matches the brute-force lexicographic optimum", () => {
        const frames = [...mod.run(defaults)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        const actual = String(last.meta["signature"]).split(",").map(Number);
        expect(actual).toEqual(bruteForce(defaults));
    });

    it("reports a valid matching whose signature is the reported one", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        const pairs = String(last.meta["pairs"]).split(",").filter(Boolean);
        const ranks = rankOf(defaults);
        const maxRank = Math.max(0, ...ranks.values());
        const leftSeen = new Set<string>();
        const rightSeen = new Set<string>();
        const matching = new Map<string, string>();
        for (const pair of pairs) {
            const [u, v] = pair.split("-") as [string, string];
            expect(defaults.left).toContain(u);
            expect(defaults.right).toContain(v);
            expect(ranks.has(`${u}|${v}`)).toBe(true);
            expect(leftSeen.has(u)).toBe(false);
            expect(rightSeen.has(v)).toBe(false);
            leftSeen.add(u);
            rightSeen.add(v);
            matching.set(u, v);
        }
        expect(signature(matching, ranks, maxRank).join(",")).toBe(last.meta["signature"]);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(defaults)]).toEqual([...mod.run(defaults)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
