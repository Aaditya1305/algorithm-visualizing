/**
 * hypergraph-spanning-tree.test.ts – Exhaustive hyperforest oracle, maximality,
 * frame shape, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hypergraph-spanning-tree";

interface Hyperedge {
    id: string;
    vertices: string[];
    weight: number;
}

interface Task {
    vertices: string[];
    hyperedges: Hyperedge[];
}

const frames = (input: unknown = mod.defaultInput) => [...mod.run(input)];

function independent(hyperedges: Hyperedge[], set: number[]): boolean {
    const limit = 1 << set.length;
    for (let mask = 1; mask < limit; mask += 1) {
        const union = new Set<string>();
        let count = 0;
        for (let j = 0; j < set.length; j += 1) {
            if ((mask & (1 << j)) === 0) continue;
            count += 1;
            for (const v of hyperedges[set[j] as number]?.vertices ?? []) union.add(v);
        }
        if (union.size < count + 1) return false;
    }
    return true;
}

function bruteMax(hyperedges: Hyperedge[]): number {
    let best = 0;
    for (let mask = 0; mask < 1 << hyperedges.length; mask += 1) {
        const set: number[] = [];
        let weight = 0;
        for (let i = 0; i < hyperedges.length; i += 1) {
            if ((mask & (1 << i)) !== 0) {
                set.push(i);
                weight += hyperedges[i]?.weight ?? 0;
            }
        }
        if (independent(hyperedges, set)) best = Math.max(best, weight);
    }
    return best;
}

describe("Hypergraph Spanning Tree", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const all = frames();
        const referenced = new Set<number>();
        for (const frame of all) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            referenced.add(frame.codeLineNumber ?? -1);
        }
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("matches the exhaustive maximum-weight hyperforest", () => {
        const task = mod.defaultInput as Task;
        const expected = bruteMax(task.hyperedges);
        expect(expected).toBe(14);
        const last = frames().at(-1);
        expect(last?.meta.weight).toBe(expected);
        expect(last?.meta.accepted).toBe(4);
    });

    it("is maximal: no rejected hyperedge can be added to the final set", () => {
        const task = mod.defaultInput as Task;
        const elements = frames().at(-1)?.meta.elements as number[];
        for (let i = 0; i < task.hyperedges.length; i += 1) {
            if (elements.includes(i)) continue;
            expect(independent(task.hyperedges, [...elements, i])).toBe(false);
        }
    });
});
