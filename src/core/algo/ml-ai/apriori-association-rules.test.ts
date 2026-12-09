/**
 * apriori-association-rules.test.ts - Brute-force subset enumeration, frame shape, coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./apriori-association-rules";
import type { VisualFrame } from "@/types";

interface Input {
    transactions: number[][];
    minSupport: number;
    minConfidence: number;
}

/** Support count by direct scan, used as the ground truth. */
function support(itemset: number[], transactions: number[][]): number {
    return transactions.filter((row) => itemset.every((item) => row.includes(item))).length;
}

/** Enumerate every non-empty subset of the item universe. */
function allSubsets(universe: number[]): number[][] {
    const sets: number[][] = [];
    for (let mask = 1; mask < 1 << universe.length; mask += 1) {
        const set: number[] = [];
        for (let bit = 0; bit < universe.length; bit += 1) {
            if ((mask & (1 << bit)) !== 0) {
                set.push(universe[bit] as number);
            }
        }
        sets.push(set);
    }
    return sets;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("AprioriAssociationRules", () => {
    it("finds exactly the frequent itemsets that brute-force enumeration finds", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const universe = [...new Set(input.transactions.flat())].sort((a, b) => a - b);
        const expected = allSubsets(universe)
            .filter((set) => support(set, input.transactions) >= input.minSupport)
            .map((set) => set.join(","))
            .sort();
        const final = frames[frames.length - 1]?.meta;
        const actual = (final?.["frequentKeys"] as string[]).slice().sort();
        expect(actual).toEqual(expected);
    });

    it("reports each frequent itemset with its true support", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1];
        const keys = final?.meta["frequentKeys"] as string[];
        const bars = final?.entities ?? [];
        for (const bar of bars) {
            const key = String(bar.metadata["itemset"]);
            expect(keys).toContain(key);
            const itemset = key.split(",").map(Number);
            expect(bar.value).toBe(support(itemset, input.transactions));
        }
    });

    it("emits only rules whose confidence clears the threshold", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const rules = frames[frames.length - 1]?.meta["rules"] as string[];
        expect(rules.length).toBeGreaterThan(0);
        const pattern = /^([\d,]+) => (\d+) \(([\d.]+)\)$/;
        for (const rule of rules) {
            const match = pattern.exec(rule);
            expect(match).not.toBeNull();
            const antecedent = (match?.[1] ?? "").split(",").map(Number);
            const consequent = Number(match?.[2]);
            const setSupport = support([...antecedent, consequent], input.transactions);
            const antecedentSupport = support(antecedent, input.transactions);
            const confidence = antecedentSupport > 0 ? setSupport / antecedentSupport : 0;
            expect(confidence).toBeGreaterThanOrEqual(input.minConfidence - 1e-9);
            expect(Number(match?.[3])).toBeCloseTo(confidence, 2);
        }
    });

    it("is deterministic for a fixed input", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
