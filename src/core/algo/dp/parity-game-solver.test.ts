/**
 * parity-game-solver.test.ts - Brute-force strategy enumeration, partition
 * property, frame shape, pseudocode coverage, determinism, termination.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./parity-game-solver";

interface Game {
    vertices: string[];
    owners: number[];
    priorities: number[];
    edges: Record<string, string[]>;
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function strategies(game: Game, player: number): Map<string, string>[] {
    const owned = game.vertices.filter((v, i) => (game.owners[i] ?? 0) === player);
    let result: Map<string, string>[] = [new Map()];
    for (const v of owned) {
        const options = game.edges[v] ?? [];
        const next: Map<string, string>[] = [];
        for (const partial of result) {
            for (const target of options) {
                const copy = new Map(partial);
                copy.set(v, target);
                next.push(copy);
            }
        }
        result = next;
    }
    return result;
}

/** Winner of the infinite play from start under a fixed strategy pair. */
function playWinner(game: Game, start: string, s0: Map<string, string>, s1: Map<string, string>): number {
    const index = new Map(game.vertices.map((v, i) => [v, i]));
    const seen = new Map<string, number>();
    const path: string[] = [];
    let v = start;
    for (;;) {
        const at = seen.get(v);
        if (at !== undefined) {
            const cycle = path.slice(at);
            const best = Math.max(...cycle.map((u) => game.priorities[index.get(u) ?? 0] ?? 0));
            return best % 2;
        }
        seen.set(v, path.length);
        path.push(v);
        const owner = game.owners[index.get(v) ?? 0] ?? 0;
        const move = (owner === 0 ? s0 : s1).get(v);
        if (move === undefined) return 1 - owner;
        v = move;
    }
}

function brute(game: Game): { 0: Set<string>; 1: Set<string> } {
    const s0 = strategies(game, 0);
    const s1 = strategies(game, 1);
    const w0 = new Set<string>();
    const w1 = new Set<string>();
    for (const v of game.vertices) {
        const can0 = s0.some((strategy0) =>
            s1.every((strategy1) => playWinner(game, v, strategy0, strategy1) === 0),
        );
        const can1 = s1.some((strategy1) =>
            s0.every((strategy0) => playWinner(game, v, strategy0, strategy1) === 1),
        );
        if (can0) w0.add(v);
        if (can1) w1.add(v);
    }
    return { 0: w0, 1: w1 };
}

const games: Game[] = [
    {
        vertices: ["A", "B", "C", "D"],
        owners: [0, 1, 0, 1],
        priorities: [2, 1, 0, 3],
        edges: { A: ["B", "C"], B: ["A"], C: ["D"], D: ["C"] },
    },
    {
        vertices: ["A", "B", "C"],
        owners: [0, 1, 0],
        priorities: [0, 1, 2],
        edges: { A: ["B"], B: ["A", "C"], C: ["C"] },
    },
    {
        vertices: ["s", "t", "u"],
        owners: [1, 0, 1],
        priorities: [1, 2, 0],
        edges: { s: ["t", "u"], t: ["s"], u: ["u"] },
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
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        used.add(f.codeLineNumber as number);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        for (const edge of f.edges) {
            expect(f.entities.some((e) => e.id === edge.sourceId)).toBe(true);
            expect(f.entities.some((e) => e.id === edge.targetId)).toBe(true);
        }
    });
    expect([...used].sort((a, b) => a - b)).toEqual(pc.map((_, i) => i));
}

describe("Parity game solver", () => {
    it("matches brute-force strategy enumeration", () => {
        for (const game of games) {
            const fs = frames(game);
            shapes(fs);
            const last = fs[fs.length - 1];
            const expected = brute(game);
            const got0 = new Set(last?.meta["winning0"] as string[]);
            const got1 = new Set(last?.meta["winning1"] as string[]);
            expect([...got0].sort()).toEqual([...expected[0]].sort());
            expect([...got1].sort()).toEqual([...expected[1]].sort());
        }
    });

    it("partitions the vertices into disjoint regions", () => {
        const fs = frames(games[0]);
        const last = fs[fs.length - 1];
        const w0 = last?.meta["winning0"] as string[];
        const w1 = last?.meta["winning1"] as string[];
        expect(w0.filter((v) => w1.includes(v))).toEqual([]);
        expect([...w0, ...w1].sort()).toEqual(["A", "B", "C", "D"]);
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
