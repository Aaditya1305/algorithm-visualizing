/**
 * felsenstein-pruning.test.ts - Exhaustive state-assignment oracle, bounds,
 * frame shape, determinism, and termination for Felsenstein pruning.
 */

import { describe, expect, it } from "vitest";
import mod from "./felsenstein-pruning";

interface PruningInput {
    parentMap: Record<string, string | null>;
    ids: string[];
    observations: Record<string, number>;
    transition: number;
    prior: number[];
}

/** Independent oracle: enumerate every state assignment and sum its weight. */
function bruteLikelihood(input: PruningInput): number {
    const ids = input.ids;
    const root = ids.find((id) => !input.parentMap[id]) ?? ids[0];
    const p = input.transition;
    let total = 0;
    for (let mask = 0; mask < 1 << ids.length; mask += 1) {
        const state = new Map<string, number>();
        ids.forEach((id, index) => state.set(id, (mask >> index) & 1));
        let weight = input.prior[state.get(root) as number] ?? 0;
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (parent && state.has(child) && state.has(parent)) {
                weight *= state.get(child) === state.get(parent) ? 1 - p : p;
            }
        }
        for (const [id, observed] of Object.entries(input.observations)) {
            if (state.get(id) !== observed) {
                weight = 0;
            }
        }
        total += weight;
    }
    return total;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(n: number, random: () => number): PruningInput {
    const ids = Array.from({ length: n }, (_, i) => `V${i}`);
    const parentMap: Record<string, string | null> = {};
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (let i = 1; i < n; i += 1) {
        const parent = ids[Math.floor(random() * i)] as string;
        parentMap[ids[i] as string] = parent;
        children.get(parent)?.push(ids[i] as string);
    }
    const observations: Record<string, number> = {};
    for (const id of ids) {
        if ((children.get(id) ?? []).length === 0 && random() < 0.9) {
            observations[id] = random() < 0.5 ? 0 : 1;
        }
    }
    return {
        parentMap,
        ids,
        observations,
        transition: Math.round(random() * 40) / 100,
        prior: [0.5, 0.5],
    };
}

describe("Felsenstein Pruning", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const input = mod.defaultInput as PruningInput;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["likelihood"] as number).toBeCloseTo(
            bruteLikelihood(input),
            10,
        );
    });

    it("matches the exhaustive oracle on random trees", () => {
        const random = seeded(424242);
        for (let trial = 0; trial < 60; trial += 1) {
            const input = randomInput(1 + Math.floor(random() * 9), random);
            const frames = [...mod.run(input)];
            const likelihood = frames[frames.length - 1]?.meta["likelihood"] as number;
            expect(likelihood, `trial ${trial}`).toBeCloseTo(bruteLikelihood(input), 10);
            expect(likelihood).toBeGreaterThanOrEqual(0);
            expect(likelihood).toBeLessThanOrEqual(1);
        }
    });

    it("every frame is well formed and every pseudocode line is used", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const usedLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            usedLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(typeof entity.metadata["parentId"]).toBe("string");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...usedLines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic, terminates, and handles an empty tree", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        const empty = [...mod.run({ parentMap: {}, ids: [] })];
        expect(empty[0]?.meta["likelihood"]).toBe(1);
    });
});
