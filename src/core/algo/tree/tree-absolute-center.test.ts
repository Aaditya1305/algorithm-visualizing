/**
 * tree-absolute-center.test.ts – Radius compared with a dense brute-force
 * scan of every point on every edge.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-absolute-center";
import type { VisualFrame } from "@/types";

interface TreeInput {
    parentMap: Record<string, string | null>;
    ids: string[];
    weights: Record<string, number>;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

function buildAdjacency(input: TreeInput): Map<string, Array<[string, number]>> {
    const adjacency = new Map<string, Array<[string, number]>>(
        input.ids.map((id) => [id, []]),
    );
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (!parent) continue;
        const weight = input.weights[child] ?? 1;
        adjacency.get(parent)?.push([child, weight]);
        adjacency.get(child)?.push([parent, weight]);
    }
    return adjacency;
}

function allDistances(input: TreeInput): Map<string, Map<string, number>> {
    const adjacency = buildAdjacency(input);
    const result = new Map<string, Map<string, number>>();
    for (const start of input.ids) {
        const distance = new Map<string, number>([[start, 0]]);
        const stack = [start];
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const [v, weight] of adjacency.get(u) ?? []) {
                if (!distance.has(v)) {
                    distance.set(v, (distance.get(u) as number) + weight);
                    stack.push(v);
                }
            }
        }
        result.set(start, distance);
    }
    return result;
}

function bruteForceRadius(input: TreeInput): number {
    const adjacency = buildAdjacency(input);
    const distances = allDistances(input);
    let best = Infinity;
    const seen = new Set<string>();
    for (const [u, neighbors] of adjacency) {
        for (const [v, weight] of neighbors) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            for (let sample = 0; sample <= 2000; sample += 1) {
                const x = (sample / 2000) * weight;
                let worst = 0;
                for (const z of input.ids) {
                    const viaU = x + (distances.get(u)?.get(z) ?? 0);
                    const viaV = weight - x + (distances.get(v)?.get(z) ?? 0);
                    worst = Math.max(worst, Math.min(viaU, viaV));
                }
                best = Math.min(best, worst);
            }
        }
    }
    return best;
}

describe("Tree Absolute Center", () => {
    it("matches a dense brute-force scan on small weighted trees", () => {
        const cases: TreeInput[] = [
            {
                parentMap: { B: "A", C: "B", D: "C" },
                ids: ["A", "B", "C", "D"],
                weights: { B: 1, C: 2, D: 1 },
            },
            {
                parentMap: { B: "A", C: "A", D: "A" },
                ids: ["A", "B", "C", "D"],
                weights: { B: 3, C: 1, D: 5 },
            },
            {
                parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
                ids: ["A", "B", "C", "D", "E", "F"],
                weights: { B: 2, C: 3, D: 1, E: 4, F: 2 },
            },
            mod.defaultInput as TreeInput,
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const radius = frames[frames.length - 1]?.meta["radius"] as number;
            expect(radius).toBeCloseTo(bruteForceRadius(input), 6);
        }
    });

    it("places the center at the point realizing the radius", () => {
        const input = mod.defaultInput as TreeInput;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]?.meta;
        const [u, v] = String(meta?.["centerEdge"]).split("-") as [string, string];
        const offset = meta?.["centerOffset"] as number;
        const adjacency = buildAdjacency(input);
        const weight = adjacency.get(u)?.find(([to]) => to === v)?.[1] ?? 0;
        const distances = allDistances(input);
        let worst = 0;
        for (const z of input.ids) {
            const viaU = offset + (distances.get(u)?.get(z) ?? 0);
            const viaV = weight - offset + (distances.get(v)?.get(z) ?? 0);
            worst = Math.max(worst, Math.min(viaU, viaV));
        }
        expect(worst).toBeCloseTo(meta?.["radius"] as number, 6);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
