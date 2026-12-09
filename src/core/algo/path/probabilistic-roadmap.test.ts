/**
 * probabilistic-roadmap.test.ts – Independent collision sampling, path
 * connectivity and cost, frame shape, pseudocode coverage, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./probabilistic-roadmap";

type Rect = [number, number, number, number];

/** Independent approximate collision test by dense sampling. */
function sampledClear(
    a: { x: number; y: number },
    b: { x: number; y: number },
    rects: Rect[],
): boolean {
    const samples = 500;
    for (let i = 0; i <= samples; i += 1) {
        const t = i / samples;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        for (const [rx, ry, rw, rh] of rects) {
            if (x > rx + 1e-6 && x < rx + rw - 1e-6 && y > ry + 1e-6 && y < ry + rh - 1e-6) {
                return false;
            }
        }
    }
    return true;
}

function runFrames(input: unknown) {
    return [...mod.run(input)];
}

describe("ProbabilisticRoadmap", () => {
    it("builds only collision-free roadmap edges", () => {
        const input = mod.defaultInput as { obstacles: Rect[] };
        const last = runFrames(mod.defaultInput).at(-1)!;
        const position = new Map(
            last.entities
                .filter((e) => e.type === "node")
                .map((e) => [e.id, { x: e.x, y: e.y }]),
        );
        expect(last.edges.length).toBeGreaterThan(0);
        for (const edge of last.edges) {
            const a = position.get(edge.sourceId)!;
            const b = position.get(edge.targetId)!;
            expect(sampledClear(a, b, input.obstacles)).toBe(true);
        }
    });

    it("returns a connected start-to-goal path with the reported cost", () => {
        const last = runFrames(mod.defaultInput).at(-1)!;
        const path = String(last.meta.path).split(">").filter(Boolean);
        expect(path[0]).toBe("start");
        expect(path.at(-1)).toBe("goal");
        const position = new Map(
            last.entities
                .filter((e) => e.type === "node")
                .map((e) => [e.id.replace("node-", ""), { x: e.x, y: e.y }]),
        );
        let cost = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = position.get(path[i]!)!;
            const b = position.get(path[i + 1]!)!;
            const edge = last.edges.find(
                (e) =>
                    (e.sourceId === `node-${path[i]}` && e.targetId === `node-${path[i + 1]}`) ||
                    (e.targetId === `node-${path[i]}` && e.sourceId === `node-${path[i + 1]}`),
            );
            expect(edge).toBeDefined();
            cost += Math.hypot(a.x - b.x, a.y - b.y);
        }
        expect(cost).toBeCloseTo(last.meta.cost as number, 6);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = runFrames(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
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
