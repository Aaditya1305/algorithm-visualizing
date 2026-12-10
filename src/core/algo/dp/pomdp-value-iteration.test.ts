/**
 * pomdp-value-iteration.test.ts - Exhaustive policy-tree enumeration,
 * frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./pomdp-value-iteration";

interface Tree {
    action: number;
    children: Tree[];
}

const TRANSITION: number[][][] = [
    [
        [1, 0],
        [0.5, 0.5],
        [0.5, 0.5],
    ],
    [
        [0, 1],
        [0.5, 0.5],
        [0.5, 0.5],
    ],
];
const OBSERVATION: number[][] = [
    [0.85, 0.15],
    [0.15, 0.85],
];
const REWARD: number[][] = [
    [-1, 10, -100],
    [-1, -100, 10],
];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function observe(belief: number[], action: number, observation: number): { po: number; next: number[] } {
    const joint = [0, 0];
    for (let s = 0; s < 2; s += 1) {
        for (let next = 0; next < 2; next += 1) {
            joint[next] = (joint[next] ?? 0) + (belief[s] ?? 0) * (TRANSITION[s]?.[action]?.[next] ?? 0);
        }
    }
    const weighted = joint.map((mass, next) => mass * (OBSERVATION[next]?.[observation] ?? 0));
    const po = weighted.reduce((sum, mass) => sum + mass, 0);
    return { po, next: po > 0 ? weighted.map((mass) => mass / po) : [0.5, 0.5] };
}

function policyTrees(depth: number): Tree[] {
    if (depth === 0) return [];
    const smaller = depth === 1 ? [] : policyTrees(depth - 1);
    if (depth === 1) {
        return [0, 1, 2].map((action) => ({ action, children: [] }));
    }
    const result: Tree[] = [];
    for (let action = 0; action < 3; action += 1) {
        for (const left of smaller) {
            for (const right of smaller) {
                result.push({ action, children: [left, right] });
            }
        }
    }
    return result;
}

function evaluate(tree: Tree | undefined, belief: number[], gamma: number): number {
    if (!tree) return 0;
    let immediate = 0;
    for (let s = 0; s < 2; s += 1) immediate += (belief[s] ?? 0) * (REWARD[s]?.[tree.action] ?? 0);
    let continuation = 0;
    for (let observation = 0; observation < 2; observation += 1) {
        const { po, next } = observe(belief, tree.action, observation);
        continuation += po * evaluate(tree.children[observation], next, gamma);
    }
    return immediate + gamma * continuation;
}

function brute(belief: number[], depth: number, gamma: number): number {
    if (depth === 0) return 0;
    const trees = policyTrees(depth);
    return Math.max(...trees.map((tree) => evaluate(tree, belief, gamma)));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    expect(fs.length).toBeGreaterThan(2);
    const used = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("grid");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        used.add(f.codeLineNumber as number);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        expect(typeof f.entities[0]?.metadata["row"]).toBe("number");
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pc.map((_, i) => i));
}

describe("POMDP value iteration", () => {
    it("matches exhaustive policy-tree enumeration for horizons up to three", () => {
        const input = { horizon: 3, gridPoints: 9, gamma: 0.95, initialBelief: 0.5 };
        const fs = frames(input);
        shapes(fs);
        const last = fs[fs.length - 1];
        const gamma = 0.95;
        for (const cell of last?.entities ?? []) {
            const h = Number(cell.metadata["row"]);
            const i = Number(cell.metadata["col"]);
            if (h > 3) continue;
            const p = i / 8;
            expect(Number(cell.value)).toBeCloseTo(brute([p, 1 - p], h, gamma), 9);
        }
    });

    it("keeps every belief on the simplex and every value finite", () => {
        const fs = frames({ horizon: 2, gridPoints: 5, gamma: 0.9, initialBelief: 0.3 });
        const last = fs[fs.length - 1];
        for (const cell of last?.entities ?? []) {
            const p = Number(cell.metadata["belief"]);
            expect(p).toBeGreaterThanOrEqual(0);
            expect(p).toBeLessThanOrEqual(1);
            expect(Number.isFinite(Number(cell.value))).toBe(true);
        }
        expect(typeof last?.meta["initialAction"]).toBe("string");
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(frames(mod.defaultInput));
        const second = JSON.stringify(frames(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
