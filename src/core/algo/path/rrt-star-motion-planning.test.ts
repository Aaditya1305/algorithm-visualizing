/**
 * rrt-star-motion-planning.test.ts – Tree invariants, collision-free edges,
 * path cost consistency, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod, { segmentFree } from "./rrt-star-motion-planning";

type Node = { id: number; x: number; y: number; parent: number; cost: number };
type Rect = [number, number, number, number];

function lastFrame(input: unknown) {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]!;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Independent approximate collision test by dense sampling. */
function sampledClear(
    a: { x: number; y: number },
    b: { x: number; y: number },
    rects: Rect[],
): boolean {
    const samples = 400;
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

describe("RRTStar", () => {
    it("detects blocked and clear segments", () => {
        const wall: Rect = [40, 0, 20, 100];
        expect(segmentFree(10, 50, 90, 50, [wall])).toBe(false);
        expect(segmentFree(10, 10, 30, 10, [wall])).toBe(true);
        expect(segmentFree(10, 50, 30, 50, [wall])).toBe(true);
        expect(segmentFree(10, 0, 10, 100, [wall])).toBe(true);
    });

    it("grows a consistent, collision-free tree and reaches the goal", () => {
        const input = mod.defaultInput as {
            obstacles: Rect[];
            goal: [number, number];
        };
        const meta = lastFrame(mod.defaultInput).meta;
        const tree = meta.tree as Node[];
        const goalNode = meta.goalNode as number;
        expect(goalNode).toBeGreaterThanOrEqual(0);
        expect(tree.length).toBeGreaterThan(2);

        for (const node of tree) {
            if (node.id === 0) {
                expect(node.parent).toBe(-1);
                expect(node.cost).toBe(0);
                continue;
            }
            const parent = tree[node.parent];
            expect(parent).toBeDefined();
            expect(node.cost).toBeCloseTo((parent as Node).cost + dist(parent as Node, node), 6);
            expect(sampledClear(parent as Node, node, input.obstacles)).toBe(true);
        }

        for (const node of tree) {
            let cursor = node;
            for (let guard = 0; cursor.parent !== -1 && guard <= tree.length; guard += 1) {
                cursor = tree[cursor.parent] as Node;
            }
            expect(cursor.id).toBe(0);
        }

        const path: Node[] = [];
        let cursor = tree[goalNode] as Node;
        for (let guard = 0; guard <= tree.length; guard += 1) {
            path.push(cursor);
            if (cursor.parent === -1) break;
            cursor = tree[cursor.parent] as Node;
        }
        path.reverse();
        let cost = 0;
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as Node;
            const b = path[i + 1] as Node;
            expect(sampledClear(a, b, input.obstacles)).toBe(true);
            cost += dist(a, b);
        }
        expect(cost).toBeCloseTo(meta.bestCost as number, 3);
        const last = path[path.length - 1] as Node;
        expect(dist(last, { x: input.goal[0], y: input.goal[1] })).toBeLessThan(1e-6);
    });

    it("emits well-shaped frames and references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames.length).toBeGreaterThan(10);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber!).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(5000);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const firstLast = first[first.length - 1]!;
        const secondLast = second[second.length - 1]!;
        expect(JSON.stringify(firstLast.meta)).toBe(JSON.stringify(secondLast.meta));
    });
});
