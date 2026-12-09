/**
 * conflict-based-search.test.ts – Brute-force optimal sum of arrival times,
 * conflict-free path validation, frame shape, coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./conflict-based-search";

type Pos = [number, number];
type Agent = { start: Pos; goal: Pos };

const directions: Pos[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0, 0],
];

function equal(a: Pos, b: Pos): boolean {
    return a[0] === b[0] && a[1] === b[1];
}

/** Independent joint-space Dijkstra: minimizes the sum of arrival times. */
function bruteSum(input: {
    size: number;
    obstacles: Array<[number, number]>;
    agents: Agent[];
}): number {
    const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
    const free = (p: Pos): boolean =>
        p[0] >= 0 &&
        p[1] >= 0 &&
        p[0] < input.size &&
        p[1] < input.size &&
        !blocked.has(`${p[0]},${p[1]}`);
    const [a0, a1] = input.agents as [Agent, Agent];
    const key = (p: Pos, q: Pos): string => `${p[0]},${p[1]}|${q[0]},${q[1]}`;
    const start = key(a0.start, a1.start);
    const dist = new Map<string, number>([[start, 0]]);
    const queue: Array<{ k: string; d: number }> = [{ k: start, d: 0 }];
    while (queue.length > 0) {
        queue.sort((x, y) => x.d - y.d);
        const { k, d } = queue.shift()!;
        if (d > (dist.get(k) ?? Infinity)) continue;
        const [first, second] = k.split("|");
        const p = first!.split(",").map(Number) as Pos;
        const q = second!.split(",").map(Number) as Pos;
        if (equal(p, a0.goal) && equal(q, a1.goal)) return d;
        const charge = (equal(p, a0.goal) ? 0 : 1) + (equal(q, a1.goal) ? 0 : 1);
        for (const d0 of directions) {
            for (const d1 of directions) {
                const np: Pos = [p[0] + d0[0], p[1] + d0[1]];
                const nq: Pos = [q[0] + d1[0], q[1] + d1[1]];
                if (!free(np) || !free(nq)) continue;
                if (equal(np, nq)) continue;
                if (equal(np, q) && equal(nq, p)) continue;
                const nk = key(np, nq);
                const nd = d + charge;
                if (nd < (dist.get(nk) ?? Infinity)) {
                    dist.set(nk, nd);
                    queue.push({ k: nk, d: nd });
                }
            }
        }
    }
    return -1;
}

function runFrames(input: unknown) {
    return [...mod.run(input)];
}

describe("ConflictBasedSearch", () => {
    it("matches the brute-force optimal sum of costs", () => {
        const input = mod.defaultInput as {
            size: number;
            obstacles: Array<[number, number]>;
            agents: Agent[];
        };
        const last = runFrames(mod.defaultInput).at(-1)!;
        expect(last.meta.optimal).toBe(true);
        expect(last.meta.cost as number).toBe(bruteSum(input));
    });

    it("returns conflict-free paths that respect the moves", () => {
        const input = mod.defaultInput as { agents: Agent[] };
        const last = runFrames(mod.defaultInput).at(-1)!;
        const paths = String(last.meta.paths)
            .split(";")
            .map((p) => p.split(">").map((cell) => cell.split(",").map(Number) as Pos));
        expect(paths.length).toBe(input.agents.length);
        paths.forEach((path, i) => {
            const agent = input.agents[i]!;
            expect(path[0]).toEqual(agent.start);
            expect(path.at(-1)).toEqual(agent.goal);
            for (let t = 0; t + 1 < path.length; t += 1) {
                const dx = Math.abs(path[t + 1]![0] - path[t]![0]);
                const dy = Math.abs(path[t + 1]![1] - path[t]![1]);
                expect(dx + dy).toBeLessThanOrEqual(1);
            }
        });
        const length = Math.max(...paths.map((p) => p.length));
        for (let t = 0; t < length; t += 1) {
            const at = paths.map((p) => p[Math.min(t, p.length - 1)]!);
            expect(equal(at[0]!, at[1]!)).toBe(false);
            if (t + 1 < length) {
                const next = paths.map((p) => p[Math.min(t + 1, p.length - 1)]!);
                expect(equal(at[0]!, next[1]!) && equal(at[1]!, next[0]!)).toBe(false);
            }
        }
        const cost = paths.reduce((sum, p) => sum + p.length - 1, 0);
        expect(cost).toBe(last.meta.cost);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = runFrames(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = runFrames(mod.defaultInput);
        const second = runFrames(mod.defaultInput);
        expect(first.length).toBeLessThan(3000);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(JSON.stringify(first.at(-1)!.meta)).toBe(JSON.stringify(second.at(-1)!.meta));
    });
});
