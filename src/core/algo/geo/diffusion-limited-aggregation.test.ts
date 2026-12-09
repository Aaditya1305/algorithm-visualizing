/**
 * diffusion-limited-aggregation.test.ts - Connectivity, one-particle-per-step
 * growth, seed reproducibility and sensitivity, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./diffusion-limited-aggregation";

function collect(input: unknown) {
    return [...mod.run(input)];
}

function clusterOf(frames: ReturnType<typeof collect>): Array<[number, number]> {
    const final = frames[frames.length - 1]!;
    return final.entities
        .filter((entity) => entity.metadata["kind"] === "cluster")
        .map((entity) => [Number(entity.metadata["x"]), Number(entity.metadata["y"])] as [number, number]);
}

describe("DiffusionLimitedAggregation", () => {
    it("grows one connected particle per round", () => {
        const frames = collect(mod.defaultInput);
        const cluster = clusterOf(frames);
        expect(cluster).toHaveLength(31);
        const set = new Set(cluster.map(([x, y]) => `${x},${y}`));
        expect(set.size).toBe(cluster.length);
        expect(set.has("0,0")).toBe(true);

        // BFS over four-neighbors from the seed must reach the whole cluster.
        const seen = new Set<string>(["0,0"]);
        const queue: Array<[number, number]> = [[0, 0]];
        while (queue.length > 0) {
            const [x, y] = queue.shift()!;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
                const key = `${x + dx},${y + dy}`;
                if (set.has(key) && !seen.has(key)) {
                    seen.add(key);
                    queue.push([x + dx, y + dy]);
                }
            }
        }
        expect(seen.size).toBe(cluster.length);

        for (const [x, y] of cluster.slice(1)) {
            const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
                set.has(`${x + dx},${y + dy}`),
            );
            expect(touches).toBe(true);
            expect(Math.hypot(x, y)).toBeLessThanOrEqual(31);
        }
    });

    it("is reproducible for a seed and varies with the seed", () => {
        const a = clusterOf(collect({ particles: 20, launchRadius: 10, seed: 7 }));
        const b = clusterOf(collect({ particles: 20, launchRadius: 10, seed: 7 }));
        const c = clusterOf(collect({ particles: 20, launchRadius: 10, seed: 99 }));
        expect(b).toEqual(a);
        expect(c).not.toEqual(a);
    });

    it("emits well-formed point frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(2);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(mod.defaultInput)).toEqual(frames);
    });
});
