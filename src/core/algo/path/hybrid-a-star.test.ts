/**
 * hybrid-a-star.test.ts – Brute-force optimal cost, kinematic validity,
 * frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./hybrid-a-star";

type Input = {
    size: number;
    obstacles: Array<[number, number]>;
    start: [number, number];
    goal: [number, number];
    maxExpansions: number;
};

const HEADINGS = 8;

function delta(h: number): [number, number] {
    const angle = (h * Math.PI) / 4;
    return [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
}

/** Independent Dijkstra over the same pose lattice. */
function bruteCost(input: Input): number {
    const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
    const free = (x: number, y: number): boolean =>
        x >= 0 && y >= 0 && x < input.size && y < input.size && !blocked.has(`${x},${y}`);
    const [sx, sy] = input.start;
    const [gx, gy] = input.goal;
    const start = `${sx},${sy},0`;
    const dist = new Map<string, number>([[start, 0]]);
    const queue: Array<{ key: string; d: number }> = [{ key: start, d: 0 }];
    while (queue.length > 0) {
        queue.sort((a, b) => a.d - b.d);
        const { key, d } = queue.shift()!;
        if (d > (dist.get(key) ?? Infinity)) continue;
        const [x, y, h] = key.split(",").map(Number) as [number, number, number];
        if (x === gx && y === gy) return d;
        for (const steer of [-1, 0, 1]) {
            const nh = (h + steer + HEADINGS) % HEADINGS;
            const [dx, dy] = delta(nh);
            const nx = x + dx;
            const ny = y + dy;
            if (!free(nx, ny)) continue;
            const nk = `${nx},${ny},${nh}`;
            const nd = d + Math.hypot(dx, dy);
            if (nd < (dist.get(nk) ?? Infinity)) {
                dist.set(nk, nd);
                queue.push({ key: nk, d: nd });
            }
        }
    }
    return -1;
}

function runFrames(input: unknown) {
    return [...mod.run(input)];
}

describe("HybridAStar", () => {
    it("matches brute force on the default instance", () => {
        const input = mod.defaultInput as Input;
        const last = runFrames(mod.defaultInput).at(-1)!;
        expect(last.meta.found).toBe(true);
        expect(last.meta.cost as number).toBeCloseTo(bruteCost(input), 6);
    });

    it("returns a kinematically valid collision-free path", () => {
        const input = mod.defaultInput as Input;
        const blocked = new Set(input.obstacles.map(([x, y]) => `${x},${y}`));
        const last = runFrames(mod.defaultInput).at(-1)!;
        const poses = String(last.meta.path)
            .split(";")
            .filter(Boolean)
            .map((p) => p.split(",").map(Number) as [number, number, number]);
        expect(poses.length).toBeGreaterThan(1);
        expect([poses[0]![0], poses[0]![1]]).toEqual(input.start);
        expect([poses.at(-1)![0], poses.at(-1)![1]]).toEqual(input.goal);
        for (let i = 0; i < poses.length; i += 1) {
            const [x, y, h] = poses[i]!;
            expect(blocked.has(`${x},${y}`)).toBe(false);
            if (i === 0) continue;
            const [px, py, ph] = poses[i - 1]!;
            const turn = Math.min((h - ph + HEADINGS) % HEADINGS, (ph - h + HEADINGS) % HEADINGS);
            expect(turn).toBeLessThanOrEqual(1);
            const [dx, dy] = delta(h);
            expect([x - px, y - py]).toEqual([dx, dy]);
        }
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
        expect(first.length).toBeLessThan(5000);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(JSON.stringify(first.at(-1)!.meta)).toBe(JSON.stringify(second.at(-1)!.meta));
    });
});
