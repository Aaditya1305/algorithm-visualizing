/**
 * watershed-segmentation.test.ts – minimax (bottleneck) oracle, connectivity,
 * frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./watershed-segmentation";
import type { VisualFrame } from "@/types";

type Cell = [number, number];

interface Grid {
    rows: number;
    cols: number;
    heights: number[][];
    labels: number[][];
}

function readGrid(frames: VisualFrame[]): Grid {
    const last = frames[frames.length - 1];
    const entities = last?.entities ?? [];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const heights = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    const labels = Array.from({ length: rows }, () => Array.from({ length: cols }, () => -1));
    for (const entity of entities) {
        const r = Number(entity.metadata["row"]);
        const c = Number(entity.metadata["col"]);
        (heights[r] as number[])[c] = Number(entity.metadata["height"]);
        (labels[r] as number[])[c] = Number(entity.metadata["label"]);
    }
    return { rows, cols, heights, labels };
}

/** Minimum over paths of the maximum height, by plain Dijkstra. */
function bottleneck(heights: number[][], seed: Cell): number[][] {
    const rows = heights.length;
    const cols = heights[0]?.length ?? 0;
    const dist = Array.from({ length: rows }, () => Array.from({ length: cols }, () => Number.POSITIVE_INFINITY));
    const done = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
    (dist[seed[0]] as number[])[seed[1]] = heights[seed[0]]?.[seed[1]] ?? 0;
    for (let round = 0; round < rows * cols; round += 1) {
        let best: Cell | null = null;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (done[r]?.[c]) continue;
                if (best === null || (dist[r]?.[c] as number) < (dist[best[0]]?.[best[1]] as number)) best = [r, c];
            }
        }
        if (best === null || !Number.isFinite(dist[best[0]]?.[best[1]])) break;
        const [r, c] = best;
        (done[r] as boolean[])[c] = true;
        for (const [dr, dc] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ] as Cell[]) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const candidate = Math.max(dist[r]?.[c] as number, heights[nr]?.[nc] ?? 0);
            if (candidate < (dist[nr]?.[nc] as number)) (dist[nr] as number[])[nc] = candidate;
        }
    }
    return dist;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
    });
}

describe("WatershedSegmentation", () => {
    it("assigns every cell to the seed with the lowest bottleneck", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const { rows, cols, heights, labels } = readGrid(frames);
        const seeds = (mod.defaultInput as { seeds: Cell[] }).seeds;
        const costs = seeds.map((seed) => bottleneck(heights, seed));
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const value = labels[r]?.[c] as number;
                expect(value).toBeGreaterThanOrEqual(0);
                const own = costs[value]?.[r]?.[c] as number;
                const all = costs.map((cost) => cost[r]?.[c] as number);
                expect(own).toBeCloseTo(Math.min(...all), 9);
                const uniqueMin = all.filter((cost) => cost === Math.min(...all));
                if (uniqueMin.length === 1) {
                    expect(value).toBe(all.indexOf(Math.min(...all)));
                }
            }
        }
    });

    it("gives each region one connected component containing its seed", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const { rows, cols, labels } = readGrid(frames);
        const seeds = (mod.defaultInput as { seeds: Cell[] }).seeds;
        for (let label = 0; label < seeds.length; label += 1) {
            const members: Cell[] = [];
            for (let r = 0; r < rows; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    if (labels[r]?.[c] === label) members.push([r, c]);
                }
            }
            expect(members.length).toBeGreaterThan(0);
            const [sr, sc] = seeds[label] as Cell;
            expect(labels[sr]?.[sc]).toBe(label);
            const member = new Set(members.map(([r, c]) => `${r},${c}`));
            const seen = new Set<string>([`${sr},${sc}`]);
            const stack: Cell[] = [[sr, sc]];
            while (stack.length > 0) {
                const [r, c] = stack.pop() as Cell;
                for (const [dr, dc] of [
                    [-1, 0],
                    [1, 0],
                    [0, -1],
                    [0, 1],
                ] as Cell[]) {
                    const key = `${r + dr},${c + dc}`;
                    if (member.has(key) && !seen.has(key)) {
                        seen.add(key);
                        stack.push([r + dr, c + dc]);
                    }
                }
            }
            expect(seen.size).toBe(members.length);
            expect(cols).toBeGreaterThan(0);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(readGrid(first).labels).toEqual(readGrid(second).labels);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
