/**
 * gabow-scaling.test.ts – Cross-check against Bellman-Ford plus frame checks.
 */

import { describe, expect, it } from "vitest";
import mod, { gabowScaling } from "./gabow-scaling";

type WeightedAdj = Record<string, Array<[string, number]>>;

function bellmanFord(graph: WeightedAdj, start: string): Map<string, number> {
    const vertices = Object.keys(graph);
    const dist = new Map<string, number>(vertices.map((v) => [v, Infinity]));
    dist.set(start, 0);
    for (let round = 0; round < vertices.length - 1; round += 1) {
        for (const [u, neighbors] of Object.entries(graph)) {
            for (const [v, w] of neighbors) {
                const du = dist.get(u) as number;
                if (du + w < (dist.get(v) as number)) dist.set(v, du + w);
            }
        }
    }
    return dist;
}

const GRAPHS: Array<{ graph: WeightedAdj; start: string }> = [
    {
        graph: {
            A: [
                ["B", 4],
                ["C", 1],
            ],
            B: [["D", 1]],
            C: [
                ["B", 2],
                ["D", 8],
            ],
            D: [["E", 2]],
            E: [],
        },
        start: "A",
    },
    { graph: { S: [["A", 0], ["B", 5]], A: [["B", 1]], B: [] }, start: "S" },
    { graph: { X: [["Y", 7]], Y: [["Z", 3]], Z: [] }, start: "X" },
];

describe("Gabow Scaling Shortest Path", () => {
    it("matches Bellman-Ford on every vertex", () => {
        for (const { graph, start } of GRAPHS) {
            const got = gabowScaling(graph, start);
            const expected = bellmanFord(graph, start);
            for (const [v, d] of expected) expect(got.get(v)).toBe(d);
        }
    });

    it("returns an empty map when the source is absent", () => {
        expect(gabowScaling({ A: [["B", 1]], B: [] }, "Z").size).toBe(0);
    });

    it("emits well-shaped frames", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(0);
        for (const frame of frames) {
            expect(frame.layout).toBe("graph");
            expect(frame.entities).toHaveLength(5);
            expect(frame.edges).toHaveLength(6);
            expect(frame.description.length).toBeGreaterThan(0);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const second = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(1000);
    });
});
