/**
 * max-min-fair-flow.test.ts – Brute-force and property checks.
 *
 * The continuous allocation is scaled to halves and compared with the best
 * discrete allocation found by enumerating every feasible vector.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./max-min-fair-flow";

interface FairTask {
    edges: Array<[string, string, number]>;
    source: string;
    sinks: Array<[string, number]>;
}

const input = mod.defaultInput as FairTask;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

/** Independent max flow (BFS augmenting) used to recompute ranks in the test. */
function maxFlow(task: FairTask, sinkSet: string[]): number {
    const cap = new Map<string, number>();
    const adjacency = new Map<string, Set<string>>();
    const add = (u: string, v: string, c: number): void => {
        cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) + c);
        if (!adjacency.has(u)) {
            adjacency.set(u, new Set());
        }
        if (!adjacency.has(v)) {
            adjacency.set(v, new Set());
        }
        adjacency.get(u)?.add(v);
        adjacency.get(v)?.add(u);
    };
    let total = 0;
    for (const [u, v, c] of task.edges) {
        add(u, v, c);
        total += c;
    }
    const virtual = "__T";
    for (const sink of sinkSet) {
        add(sink, virtual, total + 1);
    }
    let result = 0;
    for (;;) {
        const parent = new Map<string, string>();
        parent.set(task.source, "");
        const queue = [task.source];
        while (queue.length > 0) {
            const u = queue.shift();
            if (u === undefined) {
                continue;
            }
            for (const v of adjacency.get(u) ?? []) {
                if (!parent.has(v) && (cap.get(`${u}→${v}`) ?? 0) > 0) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!parent.has(virtual)) {
            break;
        }
        let amount = Infinity;
        for (let v = virtual; v !== task.source; v = parent.get(v) ?? task.source) {
            amount = Math.min(amount, cap.get(`${parent.get(v) ?? task.source}→${v}`) ?? 0);
        }
        for (let v = virtual; v !== task.source; v = parent.get(v) ?? task.source) {
            const u = parent.get(v) ?? task.source;
            cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) - amount);
            cap.set(`${v}→${u}`, (cap.get(`${v}→${u}`) ?? 0) + amount);
        }
        result += amount;
    }
    return result;
}

function greaterLexicographic(a: number[], b: number[] | null): boolean {
    if (b === null) {
        return true;
    }
    for (let i = 0; i < a.length; i += 1) {
        if ((a[i] ?? 0) !== (b[i] ?? 0)) {
            return (a[i] ?? 0) > (b[i] ?? 0);
        }
    }
    return false;
}

function lexicographicBest(task: FairTask, scale: number): number[] {
    const names = task.sinks.map(([name]) => name);
    const demands = task.sinks.map(([, demand]) => demand * scale);
    const ranks = new Array<number>(1 << names.length).fill(0);
    for (let mask = 1; mask < 1 << names.length; mask += 1) {
        const selected = names.filter((_, index) => (mask & (1 << index)) !== 0);
        ranks[mask] = maxFlow(task, selected) * scale;
    }
    let best: number[] | null = null;
    const current = new Array<number>(names.length).fill(0);
    const visit = (index: number): void => {
        if (index === names.length) {
            for (let mask = 1; mask < 1 << names.length; mask += 1) {
                let sum = 0;
                for (let i = 0; i < names.length; i += 1) {
                    if ((mask & (1 << i)) !== 0) {
                        sum += current[i] ?? 0;
                    }
                }
                if (sum > (ranks[mask] ?? 0)) {
                    return;
                }
            }
            const sorted = [...current].sort((a, b) => a - b);
            if (greaterLexicographic(sorted, best)) {
                best = sorted;
            }
            return;
        }
        for (let value = 0; value <= (demands[index] ?? 0); value += 1) {
            current[index] = value;
            visit(index + 1);
        }
    };
    visit(0);
    return best ?? [];
}

describe("MaxMinFairFlow", () => {
    it("matches the lexicographically best discrete allocation", () => {
        const scale = 2;
        const last = drain().at(-1);
        const allocations = ((last?.meta.allocations as number[]) ?? [])
            .map((value) => Math.round(value * scale))
            .sort((a, b) => a - b);
        expect(allocations).toEqual(lexicographicBest(input, scale));
    });

    it("never exceeds a cut and never exceeds a demand", () => {
        const last = drain().at(-1);
        const allocations = (last?.meta.allocations as number[]) ?? [];
        const names = input.sinks.map(([name]) => name);
        for (let mask = 1; mask < 1 << names.length; mask += 1) {
            const selected = names.filter((_, index) => (mask & (1 << index)) !== 0);
            const used = selected.reduce((sum, name) => {
                const index = names.indexOf(name);
                return sum + (allocations[index] ?? 0);
            }, 0);
            expect(used).toBeLessThanOrEqual(maxFlow(input, selected) + 1e-6);
        }
        allocations.forEach((value, index) => {
            expect(value).toBeLessThanOrEqual((input.sinks[index]?.[1] ?? 0) + 1e-6);
        });
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
