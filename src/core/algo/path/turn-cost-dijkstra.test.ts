/**
 * turn-cost-dijkstra.test.ts – Brute force over simple paths, route validity,
 * frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./turn-cost-dijkstra";

type E = [string, string, number];
type T = [string, string, string, number];
type Input = { vertices: string[]; edges: E[]; turns: T[]; start: string; target: string };

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

/** Cheapest simple path by exhaustive depth-first enumeration. */
function bruteBest(input: Input): number {
    const outgoing = new Map<string, Array<[string, number]>>();
    for (const [u, v, w] of input.edges) {
        const list = outgoing.get(u) ?? [];
        list.push([v, w]);
        outgoing.set(u, list);
    }
    const turns = new Map<string, number>();
    for (const [a, b, c, p] of input.turns) turns.set(`${a}→${b}→${c}`, p);

    let best = Infinity;
    const visit = (u: string, prev: string, cost: number, seen: Set<string>): void => {
        if (u === input.target) {
            best = Math.min(best, cost);
            return;
        }
        for (const [v, w] of outgoing.get(u) ?? []) {
            if (seen.has(v)) continue;
            const penalty = prev === "" ? 0 : (turns.get(`${prev}→${u}→${v}`) ?? 0);
            seen.add(v);
            visit(v, u, cost + w + penalty, seen);
            seen.delete(v);
        }
    };
    visit(input.start, "", 0, new Set([input.start]));
    return best === Infinity ? -1 : best;
}

function makeRandom(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state * 1664525 + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

describe("TurnCostDijkstra", () => {
    it("matches brute force on the default graph", () => {
        const input = mod.defaultInput as Input;
        expect(lastFrame(input).meta.distance).toBe(bruteBest(input));
        expect(lastFrame(input).meta.distance).toBe(4);
    });

    it("matches brute force on random small graphs with turn penalties", () => {
        const rand = makeRandom(20261208);
        for (let trial = 0; trial < 8; trial += 1) {
            const n = 3 + Math.floor(rand() * 3);
            const vertices = Array.from({ length: n }, (_, i) => `V${i}`);
            const edges: E[] = [];
            for (let v = 1; v < n; v += 1) {
                edges.push([`V${Math.floor(rand() * v)}`, `V${v}`, 1 + Math.floor(rand() * 5)]);
            }
            const extra = 1 + Math.floor(rand() * 3);
            for (let i = 0; i < extra; i += 1) {
                const u = Math.floor(rand() * n);
                let v = Math.floor(rand() * n);
                if (v === u) v = (v + 1) % n;
                edges.push([`V${u}`, `V${v}`, 1 + Math.floor(rand() * 5)]);
            }
            const turns: T[] = [];
            for (const [a, b] of edges) {
                const c = vertices[Math.floor(rand() * n)] as string;
                if (c !== a && c !== b) {
                    turns.push([a, b, c, Math.floor(rand() * 8)]);
                }
            }
            const input: Input = { vertices, edges, turns, start: "V0", target: `V${n - 1}` };
            expect(lastFrame(input).meta.distance).toBe(bruteBest(input));
        }
    });

    it("returns a route whose reported cost matches", () => {
        const input = mod.defaultInput as Input;
        const meta = lastFrame(input).meta;
        const route = String(meta.path).split("→").filter(Boolean);
        expect(route[0]).toBe(input.start);
        expect(route[route.length - 1]).toBe(input.target);
        let cost = 0;
        for (let i = 0; i + 1 < route.length; i += 1) {
            const u = route[i] as string;
            const v = route[i + 1] as string;
            const edge = input.edges.find(([a, b]) => a === u && b === v);
            expect(edge).toBeDefined();
            cost += edge?.[2] ?? 0;
            if (i > 0) {
                const prev = route[i - 1] as string;
                const turn = input.turns.find(([a, b, c]) => a === prev && b === u && c === v);
                cost += turn?.[3] ?? 0;
            }
        }
        expect(cost).toBe(meta.distance);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(5);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(4);
            expect(frame.edges).toHaveLength(5);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
