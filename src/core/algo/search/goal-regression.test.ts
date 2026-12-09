/**
 * goal-regression.test.ts – Property tests for Goal Regression Search.
 */

import { describe, expect, it } from "vitest";
import mod, { goalRegression, type RegressionProblem } from "./goal-regression";

function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Independent forward breadth-first planner. */
function forwardBfs(problem: RegressionProblem): string[] | null {
    const goal = new Set(problem.goal);
    const key = (state: Set<string>): string => [...state].sort().join("|");
    const start = new Set(problem.init);
    const queue: Array<{ state: Set<string>; plan: string[] }> = [{ state: start, plan: [] }];
    const seen = new Set<string>([key(start)]);
    while (queue.length > 0) {
        const { state, plan } = queue.shift() as { state: Set<string>; plan: string[] };
        if ([...goal].every((literal) => state.has(literal))) return plan;
        for (const action of problem.actions) {
            if (!action.pre.every((literal) => state.has(literal))) continue;
            const next = new Set(state);
            for (const literal of action.del) next.delete(literal);
            for (const literal of action.add) next.add(literal);
            const nextKey = key(next);
            if (seen.has(nextKey)) continue;
            seen.add(nextKey);
            queue.push({ state: next, plan: [...plan, action.name] });
        }
    }
    return null;
}

function execute(problem: RegressionProblem, plan: string[]): boolean {
    const state = new Set(problem.init);
    for (const name of plan) {
        const action = problem.actions.find((candidate) => candidate.name === name);
        if (!action || !action.pre.every((literal) => state.has(literal))) return false;
        for (const literal of action.del) state.delete(literal);
        for (const literal of action.add) state.add(literal);
    }
    return problem.goal.every((literal) => state.has(literal));
}

describe("Goal Regression Search", () => {
    it("matches forward BFS on seeded random planning problems", () => {
        const rng = mulberry32(17);
        const props = ["a", "b", "c", "d"];
        for (let trial = 0; trial < 40; trial += 1) {
            const actionCount = 2 + Math.floor(rng() * 4);
            const actions = Array.from({ length: actionCount }, (_, index) => {
                const pre = props.filter(() => rng() < 0.3);
                const add = props.filter(() => rng() < 0.35);
                if (add.length === 0) add.push(props[Math.floor(rng() * props.length)] as string);
                const del = props.filter((prop) => !add.includes(prop) && rng() < 0.25);
                return { name: `a${index}`, pre, add, del };
            });
            const init = props.filter(() => rng() < 0.5);
            const goal = props.filter(() => rng() < 0.35);
            if (goal.length === 0) goal.push(props[Math.floor(rng() * props.length)] as string);
            const problem = { actions, init, goal };

            const reference = forwardBfs(problem);
            const result = goalRegression(problem);
            if (reference === null) {
                expect(result.plan).toBeNull();
            } else {
                expect(result.plan).not.toBeNull();
                expect(result.plan?.length).toBe(reference.length);
                expect(execute(problem, result.plan as string[])).toBe(true);
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = new Set<number>();
        for (const frame of mod.run(mod.defaultInput)) {
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
        expect(first[first.length - 1]?.stepNumber).toBe(first.length - 1);
    });
});
