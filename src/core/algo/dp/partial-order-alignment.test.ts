/**
 * partial-order-alignment.test.ts - Needleman-Wunsch on a chain, exhaustive
 * path-and-alignment enumeration, frame shape, pseudocode coverage,
 * determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./partial-order-alignment";

interface Dag {
    nodes: string[];
    bases: string[];
    edges: Array<[string, string]>;
}

interface Case {
    dag: Dag;
    query: string;
    match: number;
    mismatch: number;
    gap: number;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function needlemanWunsch(a: string, b: string, match: number, mismatch: number, gap: number): number {
    const dp: number[][] = Array.from({ length: a.length + 1 }, () =>
        new Array<number>(b.length + 1).fill(0),
    );
    for (let i = 1; i <= a.length; i += 1) (dp[i] as number[])[0] = i * gap;
    for (let j = 1; j <= b.length; j += 1) (dp[0] as number[])[j] = j * gap;
    for (let i = 1; i <= a.length; i += 1) {
        for (let j = 1; j <= b.length; j += 1) {
            const substitution = a[i - 1] === b[j - 1] ? match : mismatch;
            (dp[i] as number[])[j] = Math.max(
                (dp[i - 1]?.[j - 1] ?? 0) + substitution,
                (dp[i - 1]?.[j] ?? 0) + gap,
                (dp[i]?.[j - 1] ?? 0) + gap,
            );
        }
    }
    return dp[a.length]?.[b.length] ?? 0;
}

function paths(dag: Dag): string[] {
    const base = new Map(dag.nodes.map((node, i) => [node, dag.bases[i] ?? ""]));
    const succ = new Map<string, string[]>(dag.nodes.map((node) => [node, []]));
    for (const [from, to] of dag.edges) (succ.get(from) as string[]).push(to);
    const source = dag.nodes[0] as string;
    const sink = dag.nodes[dag.nodes.length - 1] as string;
    const result: string[] = [];
    const walk = (node: string, text: string): void => {
        const next = text + (base.get(node) ?? "");
        if (node === sink) {
            result.push(next);
            return;
        }
        for (const child of succ.get(node) ?? []) walk(child, next);
    };
    walk(source, "");
    return result;
}

function bestAlignment(a: string, b: string, match: number, mismatch: number, gap: number): number {
    let best = -Infinity;
    const visit = (i: number, j: number, score: number): void => {
        if (i === a.length && j === b.length) {
            best = Math.max(best, score);
            return;
        }
        if (i < a.length && j < b.length) {
            visit(i + 1, j + 1, score + (a[i] === b[j] ? match : mismatch));
        }
        if (i < a.length) visit(i + 1, j, score + gap);
        if (j < b.length) visit(i, j + 1, score + gap);
    };
    visit(0, 0, 0);
    return best;
}

function brute(c: Case): number {
    let best = -Infinity;
    for (const path of paths(c.dag)) {
        best = Math.max(best, bestAlignment(path, c.query, c.match, c.mismatch, c.gap));
    }
    return best;
}

const chain: Dag = {
    nodes: ["s", "x1", "x2", "x3", "x4", "e"],
    bases: ["", "A", "C", "G", "T", ""],
    edges: [
        ["s", "x1"],
        ["x1", "x2"],
        ["x2", "x3"],
        ["x3", "x4"],
        ["x4", "e"],
    ],
};

const cases: Case[] = [
    {
        dag: {
            nodes: ["s", "A1", "C1", "A2", "T1", "e"],
            bases: ["", "A", "C", "A", "T", ""],
            edges: [
                ["s", "A1"],
                ["s", "C1"],
                ["A1", "A2"],
                ["C1", "A2"],
                ["A2", "T1"],
                ["T1", "e"],
            ],
        },
        query: "ACG",
        match: 2,
        mismatch: -1,
        gap: -2,
    },
    { dag: chain, query: "ACGT", match: 2, mismatch: -1, gap: -2 },
    { dag: chain, query: "AGT", match: 1, mismatch: -1, gap: -1 },
];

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

describe("Partial order alignment", () => {
    it("matches exhaustive path and alignment enumeration", () => {
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["finalScore"])).toBe(brute(c));
        }
    });

    it("reduces to Needleman-Wunsch on a chain", () => {
        const fs = frames({ dag: chain, query: "AGT", match: 1, mismatch: -1, gap: -1 });
        const last = fs[fs.length - 1];
        expect(Number(last?.meta["finalScore"])).toBe(
            needlemanWunsch("ACGT", "AGT", 1, -1, -1),
        );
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
