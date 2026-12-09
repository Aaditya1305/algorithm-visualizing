/**
 * rainbow-spanning-tree.test.ts – Brute-force and property checks.
 *
 * The graph is small enough to enumerate every edge subset, so we can compare
 * the module's answer with the true existence of a rainbow spanning tree.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rainbow-spanning-tree";

interface TreeTask {
    vertices: string[];
    edges: Array<[string, string, string]>;
}

const input = mod.defaultInput as TreeTask;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function isRainbowTree(task: TreeTask, selection: number[]): boolean {
    if (selection.length !== task.vertices.length - 1) {
        return false;
    }
    const parent = task.vertices.map((_, index) => index);
    const find = (value: number): number => (parent[value] === value ? value : find(parent[value] as number));
    const colors = new Set<string>();
    for (const index of selection) {
        const edge = task.edges[index];
        if (!edge) {
            return false;
        }
        const a = task.vertices.indexOf(edge[0]);
        const b = task.vertices.indexOf(edge[1]);
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) {
            return false;
        }
        parent[ra] = rb;
        if (colors.has(edge[2])) {
            return false;
        }
        colors.add(edge[2]);
    }
    const roots = new Set(task.vertices.map((_, index) => find(index)));
    return roots.size === 1;
}

function bruteForce(task: TreeTask): boolean {
    const edgeCount = task.edges.length;
    for (let mask = 0; mask < 1 << edgeCount; mask += 1) {
        const selection: number[] = [];
        for (let index = 0; index < edgeCount; index += 1) {
            if ((mask & (1 << index)) !== 0) {
                selection.push(index);
            }
        }
        if (isRainbowTree(task, selection)) {
            return true;
        }
    }
    return false;
}

describe("RainbowSpanningTree", () => {
    it("finds a rainbow tree exactly when one exists", () => {
        const frames = drain();
        const last = frames.at(-1);
        expect(Boolean(last?.meta.rainbow)).toBe(bruteForce(input));
    });

    it("returns a valid rainbow spanning tree when it claims one", () => {
        const last = drain().at(-1);
        if (Boolean(last?.meta.rainbow)) {
            const chosen = (last?.meta.chosenEdges as number[]) ?? [];
            expect(isRainbowTree(input, chosen)).toBe(true);
        }
    });

    it("reports no rainbow tree for a graph with a repeated-only palette", () => {
        const frames = drain({
            vertices: ["A", "B", "C"],
            edges: [
                ["A", "B", "red"],
                ["B", "C", "red"],
                ["A", "C", "red"],
            ],
        });
        expect(Boolean(frames.at(-1)?.meta.rainbow)).toBe(false);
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
