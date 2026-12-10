/**
 * yao-graph.test.ts – cone-nearest oracle, frame shape, connectivity,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./yao-graph";
import type { VisualFrame } from "@/types";

type Pt = [number, number];

function dist2(a: Pt, b: Pt): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return dx * dx + dy * dy;
}

function coneOf(from: Pt, to: Pt, k: number): number {
    let angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    if (angle < 0) angle += 2 * Math.PI;
    return Math.min(k - 1, Math.floor((angle * k) / (2 * Math.PI)));
}

/** Independent brute force: nearest partner per cone, per point. */
function oracleEdges(points: Pt[], k: number): Set<string> {
    const edges = new Set<string>();
    for (let i = 0; i < points.length; i += 1) {
        const nearest = new Map<number, number>();
        for (let j = 0; j < points.length; j += 1) {
            if (i === j) continue;
            const cone = coneOf(points[i] as Pt, points[j] as Pt, k);
            const current = nearest.get(cone);
            if (current === undefined || dist2(points[i] as Pt, points[j] as Pt) < dist2(points[i] as Pt, points[current] as Pt)) {
                nearest.set(cone, j);
            }
        }
        for (const j of nearest.values()) edges.add(`${Math.min(i, j)}-${Math.max(i, j)}`);
    }
    return edges;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(mod.pseudocode?.length ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

function finalEdges(frames: VisualFrame[]): Set<string> {
    const last = frames[frames.length - 1];
    return new Set((last?.edges ?? []).map((edge) => edge.id.replace(/^e-/, "")));
}

describe("YaoGraph", () => {
    it("matches the brute-force cone-nearest edge set", () => {
        const input = mod.defaultInput as { points: Pt[]; cones: number };
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        expect(finalEdges(frames)).toEqual(oracleEdges(input.points, input.cones));
    });

    it("keeps each edge as a cone-nearest pair at one of its endpoints", () => {
        const input = mod.defaultInput as { points: Pt[]; cones: number };
        const frames = [...mod.run(mod.defaultInput)];
        const isConeNearest = (endpoint: number, other: number): boolean => {
            const cone = coneOf(input.points[endpoint] as Pt, input.points[other] as Pt, input.cones);
            return input.points.every((point, j) => {
                if (j === endpoint) return true;
                if (coneOf(input.points[endpoint] as Pt, point, input.cones) !== cone) return true;
                return dist2(input.points[endpoint] as Pt, point) >= dist2(input.points[endpoint] as Pt, input.points[other] as Pt);
            });
        };
        for (const key of finalEdges(frames)) {
            const [a, b] = key.split("-").map(Number) as [number, number];
            expect(isConeNearest(a, b) || isConeNearest(b, a)).toBe(true);
        }
    });

    it("produces a connected graph for the default six cones", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const edges = finalEdges(frames);
        const adjacency = new Map<number, number[]>();
        for (const key of edges) {
            const [a, b] = key.split("-").map(Number) as [number, number];
            adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
            adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
        }
        const seen = new Set<number>([0]);
        const stack = [0];
        while (stack.length > 0) {
            const node = stack.pop() as number;
            for (const next of adjacency.get(node) ?? []) {
                if (!seen.has(next)) {
                    seen.add(next);
                    stack.push(next);
                }
            }
        }
        const count = (mod.defaultInput as { points: Pt[] }).points.length;
        expect(seen.size).toBe(count);
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalEdges(first)).toEqual(finalEdges(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
