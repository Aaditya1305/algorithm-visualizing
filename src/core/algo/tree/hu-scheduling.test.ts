/**
 * hu-scheduling.test.ts - Exhaustive optimal makespan oracle, schedule validity,
 * frame shape, determinism, and termination for Hu's algorithm.
 */

import { describe, expect, it } from "vitest";
import mod from "./hu-scheduling";

interface HuInput {
    parentMap: Record<string, string | null>;
    ids: string[];
    processors: number;
}

/** Exhaustive optimum over every choice of ready subset at each slot. */
function optimalMakespan(input: HuInput): number {
    const index = new Map(input.ids.map((id, i) => [id, i]));
    const n = input.ids.length;
    const pred = input.ids.map((id) => {
        const parent = input.parentMap[id];
        return parent && index.has(parent) ? 1 << (index.get(parent) as number) : 0;
    });
    const full = (1 << n) - 1;
    const memo = new Map<number, number>();
    const rec = (done: number): number => {
        if (done === full) {
            return 0;
        }
        if (memo.has(done)) {
            return memo.get(done) as number;
        }
        const ready: number[] = [];
        for (let i = 0; i < n; i += 1) {
            if (!(done & (1 << i)) && (pred[i] & ~done) === 0) {
                ready.push(i);
            }
        }
        let best = Infinity;
        for (let subset = 1; subset < 1 << ready.length; subset += 1) {
            let bits = 0;
            let count = 0;
            let mask = 0;
            for (let j = 0; j < ready.length; j += 1) {
                if (subset & (1 << j)) {
                    bits += 1;
                    count += 1;
                    mask |= 1 << (ready[j] as number);
                }
            }
            if (count > input.processors) {
                continue;
            }
            best = Math.min(best, 1 + rec(done | mask));
        }
        memo.set(done, best);
        return best;
    };
    return rec(0);
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(n: number, random: () => number): HuInput {
    const ids = Array.from({ length: n }, (_, i) => `T${i}`);
    const parentMap: Record<string, string | null> = {};
    for (let i = 1; i < n; i += 1) {
        if (random() < 0.8) {
            parentMap[ids[i] as string] = ids[Math.floor(random() * i)] as string;
        }
    }
    return { parentMap, ids, processors: 1 + Math.floor(random() * 3) };
}

describe("Hu's Tree Scheduling", () => {
    it("matches the exhaustive optimum on the default input", () => {
        const input = mod.defaultInput as HuInput;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["makespan"]).toBe(optimalMakespan(input));
    });

    it("matches the exhaustive optimum on random forests", () => {
        const random = seeded(13579);
        for (let trial = 0; trial < 40; trial += 1) {
            const input = randomInput(1 + Math.floor(random() * 8), random);
            const frames = [...mod.run(input)];
            expect(frames[frames.length - 1]?.meta["makespan"], `trial ${trial}`).toBe(
                optimalMakespan(input),
            );
        }
    });

    it("produces a precedence-respecting schedule within capacity", () => {
        const input = mod.defaultInput as HuInput;
        const frames = [...mod.run(input)];
        const schedule = frames[frames.length - 1]?.meta["schedule"] as string[][];
        expect(schedule.flat().sort()).toEqual([...input.ids].sort());
        const slotOf = new Map<string, number>();
        schedule.forEach((slot, time) => {
            expect(slot.length).toBeLessThanOrEqual(input.processors);
            for (const id of slot) {
                slotOf.set(id, time);
            }
        });
        for (const [child, parent] of Object.entries(input.parentMap)) {
            if (parent) {
                expect(slotOf.get(parent) as number).toBeLessThan(slotOf.get(child) as number);
            }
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

    it("is deterministic, terminates, and handles one processor", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const input = mod.defaultInput as HuInput;
        const single = [...mod.run({ ...input, processors: 1 })];
        expect(single[single.length - 1]?.meta["makespan"]).toBe(input.ids.length);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });
});
