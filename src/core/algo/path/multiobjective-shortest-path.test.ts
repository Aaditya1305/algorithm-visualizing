/**
 * multiobjective-shortest-path.test.ts – Brute-force Pareto checks.
 *
 * Every simple path is enumerated and filtered for Pareto optimality, then
 * compared with the frontier the module reports at the target.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./multiobjective-shortest-path";

interface BiTask {
    graph: Record<string, Array<[string, number, number]>>;
    start: string;
    target: string;
}

const input = mod.defaultInput as BiTask;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function bruteFrontier(task: BiTask): Array<[number, number]> {
    const pairs: Array<[number, number]> = [];
    const visit = (vertex: string, c1: number, c2: number, seen: Set<string>): void => {
        if (vertex === task.target) {
            pairs.push([c1, c2]);
            return;
        }
        for (const [next, w1, w2] of task.graph[vertex] ?? []) {
            if (seen.has(next)) {
                continue;
            }
            seen.add(next);
            visit(next, c1 + w1, c2 + w2, seen);
            seen.delete(next);
        }
    };
    visit(task.start, 0, 0, new Set([task.start]));
    const frontier = pairs.filter(
        (pair, index) =>
            !pairs.some(
                (other, otherIndex) =>
                    otherIndex !== index &&
                    other[0] <= pair[0] &&
                    other[1] <= pair[1] &&
                    (other[0] < pair[0] || other[1] < pair[1]),
            ),
    );
    const unique = new Map<string, [number, number]>();
    for (const pair of frontier) {
        unique.set(`${pair[0]}|${pair[1]}`, pair);
    }
    return [...unique.values()].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
}

describe("MultiobjectiveShortestPath", () => {
    it("reports the brute-force Pareto frontier at the target", () => {
        const last = drain().at(-1);
        const reported = (last?.meta.targetFrontier as number[][]) ?? [];
        expect(reported).toEqual(bruteFrontier(input));
    });

    it("keeps every frontier mutually nondominated", () => {
        const frames = drain();
        for (const frame of frames) {
            const frontier = (frame.meta.frontier as Record<string, number[][]>) ?? {};
            for (const labels of Object.values(frontier)) {
                for (let i = 0; i < labels.length; i += 1) {
                    for (let j = 0; j < labels.length; j += 1) {
                        if (i === j) {
                            continue;
                        }
                        const a = labels[i] ?? [0, 0];
                        const b = labels[j] ?? [0, 0];
                        const dominates =
                            a[0]! <= b[0]! && a[1]! <= b[1]! && (a[0]! < b[0]! || a[1]! < b[1]!);
                        expect(dominates).toBe(false);
                    }
                }
            }
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(500);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
