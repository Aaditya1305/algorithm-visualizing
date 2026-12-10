/**
 * tree-quartet-distance.test.ts - Independent distance-based quartet oracle,
 * symmetry, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-quartet-distance";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface QuartetInput {
    first: TreeSpec;
    second: TreeSpec;
}

function adjacency(spec: TreeSpec): Map<string, string[]> {
    const adj = new Map<string, string[]>();
    for (const id of spec.ids) {
        adj.set(id, []);
    }
    for (const [child, parent] of Object.entries(spec.parentMap)) {
        if (parent && adj.has(child) && adj.has(parent)) {
            adj.get(child)?.push(parent);
            adj.get(parent)?.push(child);
        }
    }
    return adj;
}

function distances(adj: Map<string, string[]>, from: string): Map<string, number> {
    const dist = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const next of adj.get(current) ?? []) {
            if (!dist.has(next)) {
                dist.set(next, (dist.get(current) ?? 0) + 1);
                queue.push(next);
            }
        }
    }
    return dist;
}

/** Independent oracle: the split whose within-pair distance sum is strictly least. */
function oracleQuartet(spec: TreeSpec, leaves: [string, string, string, string]): string {
    const adj = adjacency(spec);
    const [a, b, c, d] = leaves;
    const da = distances(adj, a);
    const db = distances(adj, b);
    const dc = distances(adj, c);
    const pair = (x: string, y: string, dx: Map<string, number>): number => dx.get(y) ?? Infinity;
    const sums = [
        { label: `${a}${b}|${c}${d}`, value: pair(a, b, da) + pair(c, d, dc) },
        { label: `${a}${c}|${b}${d}`, value: pair(a, c, da) + pair(b, d, db) },
        { label: `${a}${d}|${b}${c}`, value: pair(a, d, da) + pair(b, c, db) },
    ];
    const best = Math.min(...sums.map((entry) => entry.value));
    const winners = sums.filter((entry) => entry.value === best);
    return winners.length === 1 ? (winners[0]?.label as string) : "unresolved";
}

function oracleDistance(input: QuartetInput): { differing: number; total: number } {
    const leavesOf = (spec: TreeSpec): string[] => {
        const adj = adjacency(spec);
        return spec.ids.filter((id) => (adj.get(id) ?? []).length <= 1);
    };
    const shared = leavesOf(input.first)
        .filter((leaf) => leavesOf(input.second).includes(leaf))
        .sort();
    let differing = 0;
    let total = 0;
    for (let i = 0; i < shared.length; i += 1) {
        for (let j = i + 1; j < shared.length; j += 1) {
            for (let k = j + 1; k < shared.length; k += 1) {
                for (let l = k + 1; l < shared.length; l += 1) {
                    const quartet: [string, string, string, string] = [
                        shared[i] as string,
                        shared[j] as string,
                        shared[k] as string,
                        shared[l] as string,
                    ];
                    total += 1;
                    if (oracleQuartet(input.first, quartet) !== oracleQuartet(input.second, quartet)) {
                        differing += 1;
                    }
                }
            }
        }
    }
    return { differing, total };
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomSpec(
    leaves: string[],
    prefix: string,
    random: () => number,
    counter: { n: number },
): TreeSpec {
    if (leaves.length === 1) {
        return { parentMap: {}, ids: [leaves[0] as string] };
    }
    const split = 1 + Math.floor(random() * (leaves.length - 1));
    const left = randomSpec(leaves.slice(0, split), prefix, random, counter);
    const right = randomSpec(leaves.slice(split), prefix, random, counter);
    const id = `${prefix}${counter.n}`;
    counter.n += 1;
    return {
        parentMap: { ...left.parentMap, ...right.parentMap, [left.ids[0] as string]: id, [right.ids[0] as string]: id },
        ids: [id, ...left.ids, ...right.ids],
    };
}

describe("Quartet Distance", () => {
    it("matches the independent oracle on the default input", () => {
        const input = mod.defaultInput as QuartetInput;
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        const expected = oracleDistance(input);
        expect(last?.meta["differing"]).toBe(expected.differing);
        expect(last?.meta["total"]).toBe(expected.total);
    });

    it("matches the independent oracle on random tree pairs", () => {
        const random = seeded(777001);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 4 + Math.floor(random() * 4);
            const leaves = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
            const first = randomSpec(leaves, `X${trial}_`, random, { n: 0 });
            const second = randomSpec(leaves, `Y${trial}_`, random, { n: 0 });
            const frames = [...mod.run({ first, second })];
            const last = frames[frames.length - 1];
            const expected = oracleDistance({ first, second });
            expect(last?.meta["differing"], `trial ${trial}`).toBe(expected.differing);
            expect(last?.meta["total"], `trial ${trial}`).toBe(expected.total);
        }
    });

    it("is zero on identical trees and symmetric under swapping", () => {
        const input = mod.defaultInput as QuartetInput;
        const self = [...mod.run({ first: input.first, second: input.first })];
        expect(self[self.length - 1]?.meta["differing"]).toBe(0);
        const forward = [...mod.run(input)];
        const backward = [...mod.run({ first: input.second, second: input.first })];
        expect(backward[backward.length - 1]?.meta["differing"]).toBe(
            forward[forward.length - 1]?.meta["differing"],
        );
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

    it("is deterministic and terminates", () => {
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
    });
});
