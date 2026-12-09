import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import snake from "./snake-in-the-box";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function collect(input: unknown): VisualFrame[] {
    return [...snake.run(input)];
}

const popcount = (x: number): number => {
    let count = 0;
    let value = x;
    while (value) {
        value &= value - 1;
        count += 1;
    }
    return count;
};

function neighborMasks(dimension: number): number[] {
    const size = 1 << dimension;
    return Array.from({ length: size }, (_, v) => {
        let mask = 0;
        for (let bit = 0; bit < dimension; bit += 1) {
            mask |= 1 << (v ^ (1 << bit));
        }
        return mask;
    });
}

function isInducedPath(subset: number, neighbors: number[]): boolean {
    const size = neighbors.length;
    const vertices: number[] = [];
    for (let v = 0; v < size; v += 1) {
        if ((subset >> v) & 1) {
            vertices.push(v);
        }
    }
    if (vertices.length === 1) {
        return true;
    }
    let endpoints = 0;
    for (const v of vertices) {
        const degree = popcount((neighbors[v] as number) & subset);
        if (degree === 1) {
            endpoints += 1;
        } else if (degree !== 2) {
            return false;
        }
    }
    if (endpoints !== 2) {
        return false;
    }
    const seen = new Set<number>([vertices[0] as number]);
    const stack = [vertices[0] as number];
    while (stack.length > 0) {
        const u = stack.pop() as number;
        const forward = (neighbors[u] as number) & subset;
        for (let v = 0; v < size; v += 1) {
            if ((forward >> v) & 1 && !seen.has(v)) {
                seen.add(v);
                stack.push(v);
            }
        }
    }
    return seen.size === vertices.length;
}

/** Brute force: check every vertex subset for being an induced path. */
function reference(dimension: number): number {
    const neighbors = neighborMasks(dimension);
    const size = neighbors.length;
    let best = 0;
    for (let subset = 1; subset < 1 << size; subset += 1) {
        const count = popcount(subset);
        if (count <= best) {
            continue;
        }
        if (isInducedPath(subset, neighbors)) {
            best = count;
        }
    }
    return best;
}

describe("Snake in the Box", () => {
    it("finds the longest induced path for d = 1..4", () => {
        for (let dimension = 1; dimension <= 4; dimension += 1) {
            const frames = collect({ dimension });
            const meta = frames.at(-1)?.meta as Record<string, unknown>;
            const expected = reference(dimension);
            expect(meta.bestLength).toBe(expected);
            const path = meta.bestPath as string[];
            expect(path.length).toBe(expected);
            expect(new Set(path).size).toBe(path.length);
        }
    });

    it("reports a path that is induced and maximal in length", () => {
        const frames = collect({ dimension: 4 });
        const meta = frames.at(-1)?.meta as Record<string, unknown>;
        const path = (meta.bestPath as string[]).map(Number);
        const neighbors = neighborMasks(4);
        let subset = 0;
        for (const v of path) {
            subset |= 1 << v;
        }
        expect(isInducedPath(subset, neighbors)).toBe(true);
        const order = path;
        for (let i = 0; i + 1 < order.length; i += 1) {
            const a = order[i] as number;
            const b = order[i + 1] as number;
            expect(popcount(a ^ b)).toBe(1);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(snake.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(snake.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(snake.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(snake.defaultInput);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(snake.defaultInput)));
    });
});
