/**
 * eisner-dependency-parsing.test.ts - Brute-force enumeration of rooted
 * projective trees, frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./eisner-dependency-parsing";

interface Case {
    tokens: string[];
    scores: number[][];
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function score(c: Case, head: number, dependent: number): number {
    if (head === dependent || dependent === 0) return -Infinity;
    return c.scores[head]?.[dependent] ?? 0;
}

/** Best score over every projective arborescence rooted at token 0. */
function brute(c: Case): number {
    const n = c.tokens.length;
    const parent = new Array<number>(n).fill(-1);
    let best = -Infinity;
    const assign = (node: number): void => {
        if (node === n) {
            for (let v = 1; v < n; v += 1) {
                let cursor = v;
                const seen = new Set<number>();
                while (cursor !== 0) {
                    if (seen.has(cursor)) return;
                    seen.add(cursor);
                    cursor = parent[cursor] ?? -1;
                    if (cursor < 0) return;
                }
            }
            const edges: Array<[number, number]> = [];
            for (let v = 1; v < n; v += 1) edges.push([parent[v] ?? 0, v]);
            for (let x = 0; x < edges.length; x += 1) {
                for (let y = x + 1; y < edges.length; y += 1) {
                    const [h1, d1] = edges[x] as [number, number];
                    const [h2, d2] = edges[y] as [number, number];
                    const a = Math.min(h1, d1);
                    const b = Math.max(h1, d1);
                    const cc = Math.min(h2, d2);
                    const dd = Math.max(h2, d2);
                    if ((a < cc && cc < b && b < dd) || (cc < a && a < dd && dd < b)) return;
                }
            }
            let total = 0;
            for (const [head, dependent] of edges) total += score(c, head, dependent);
            best = Math.max(best, total);
            return;
        }
        for (let p = 0; p < n; p += 1) {
            if (p === node) continue;
            parent[node] = p;
            assign(node + 1);
        }
    };
    assign(1);
    return best;
}

const cases: Case[] = [
    {
        tokens: ["ROOT", "I", "saw", "her"],
        scores: [
            [-999, 0, 3, 0],
            [1, -999, 1, 0],
            [2, 2, -999, 2],
            [0, 0, 1, -999],
        ],
    },
    {
        tokens: ["ROOT", "a", "b", "c", "d"],
        scores: [
            [-999, 1, 4, 0, 2],
            [3, -999, 2, 1, 0],
            [1, 3, -999, 5, 2],
            [2, 0, 4, -999, 3],
            [0, 2, 1, 2, -999],
        ],
    },
    {
        tokens: ["ROOT", "x", "y"],
        scores: [
            [-999, 2, 5],
            [4, -999, 1],
            [3, 2, -999],
        ],
    },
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

describe("Eisner projective dependency parsing", () => {
    it("matches brute-force enumeration of projective trees", () => {
        for (const c of cases) {
            const fs = frames(c);
            shapes(fs);
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["finalScore"])).toBe(brute(c));
        }
    });

    it("keeps every stored score finite or deliberately unreachable", () => {
        const fs = frames(cases[0]);
        const last = fs[fs.length - 1];
        for (const cell of last?.entities ?? []) {
            expect(Number.isFinite(Number(cell.value))).toBe(true);
            expect(cell.metadata["chart"] === "incomplete" || cell.metadata["chart"] === "complete").toBe(true);
        }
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
