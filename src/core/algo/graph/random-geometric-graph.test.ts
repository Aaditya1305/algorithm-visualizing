import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import geometric from "./random-geometric-graph";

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
    return [...geometric.run(input)];
}

interface GeoMeta {
    n: number;
    radius: number;
    seed: number;
    edges: string[];
    points: Array<[number, number]>;
}

function finalMeta(input: unknown): GeoMeta {
    const frames = collect(input);
    return frames.at(-1)?.meta as unknown as GeoMeta;
}

describe("Random Geometric Graph", () => {
    it("includes exactly the pairs within the radius", () => {
        const meta = finalMeta(geometric.defaultInput);
        const edges = new Set(meta.edges);
        const labels = Array.from({ length: meta.n }, (_, i) => String.fromCharCode(65 + i));
        expect(meta.points.length).toBe(meta.n);
        for (let i = 0; i < meta.n; i += 1) {
            for (let j = i + 1; j < meta.n; j += 1) {
                const [xi, yi] = meta.points[i] as [number, number];
                const [xj, yj] = meta.points[j] as [number, number];
                const distance = Math.sqrt((xi - xj) ** 2 + (yi - yj) ** 2);
                const key = `${labels[i]}-${labels[j]}`;
                expect(edges.has(key)).toBe(distance <= meta.radius);
            }
        }
    });

    it("is deterministic and respects the radius extremes", () => {
        const a = finalMeta({ n: 7, radius: 0.25, seed: 99 });
        const b = finalMeta({ n: 7, radius: 0.25, seed: 99 });
        expect(a.edges).toEqual(b.edges);
        expect(a.points).toEqual(b.points);

        expect(finalMeta({ n: 6, radius: 0, seed: 3 }).edges).toEqual([]);
        expect(finalMeta({ n: 6, radius: 2, seed: 3 }).edges.length).toBe((6 * 5) / 2);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(geometric.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(geometric.pseudocode!.length);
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
        expect(lines.size).toBe(geometric.pseudocode!.length);
    });

    it("terminates and is deterministic frame by frame", () => {
        const first = collect(geometric.defaultInput);
        expect(first.length).toBeLessThan(300);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(geometric.defaultInput)));
    });
});
