/**
 * critical-path-method.test.ts – Longest-path check, critical-path validity,
 * frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./critical-path-method";

interface Input {
    vertices: string[];
    edges: Array<[string, string]>;
    durations: Record<string, number>;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

/** Brute force the longest activity-weighted source-to-sink path. */
function longestPath(data: Input): number {
    const successors = new Map<string, string[]>(data.vertices.map((v) => [v, []]));
    const hasPred = new Set<string>();
    for (const [u, v] of data.edges) {
        successors.get(u)?.push(v);
        hasPred.add(v);
    }
    const sources = data.vertices.filter((v) => !hasPred.has(v));
    const walk = (v: string): number => {
        const next = successors.get(v) ?? [];
        const tail = next.length === 0 ? 0 : Math.max(...next.map(walk));
        return (data.durations[v] ?? 1) + tail;
    };
    return Math.max(...sources.map(walk));
}

describe("CriticalPathMethod", () => {
    it("reports the longest path length as the project duration", () => {
        expect(Number(lastFrame().meta.projectDuration)).toBe(longestPath(input));
    });

    it("returns a real path of zero-slack activities with the right weight", () => {
        const frame = lastFrame();
        const path = String(frame.meta.criticalPath).split(" → ").filter(Boolean);
        const slack = frame.meta.slack as Record<string, number>;
        expect(path.length).toBeGreaterThan(0);
        const edges = new Set(input.edges.map(([u, v]) => `${u}>${v}`));
        for (let i = 0; i + 1 < path.length; i += 1) {
            expect(edges.has(`${path[i]}>${path[i + 1]}`)).toBe(true);
        }
        for (const v of path) {
            expect(slack[v]).toBe(0);
        }
        const weight = path.reduce((sum, v) => sum + (input.durations[v] ?? 1), 0);
        expect(weight).toBe(Number(frame.meta.projectDuration));
    });

    it("keeps slack consistent with earliest and latest schedules", () => {
        const frame = lastFrame();
        const es = frame.meta.es as Record<string, number>;
        const ls = frame.meta.ls as Record<string, number>;
        const slack = frame.meta.slack as Record<string, number>;
        for (const v of input.vertices) {
            expect(slack[v]).toBe(ls[v]! - es[v]!);
            expect(slack[v]).toBeGreaterThanOrEqual(0);
        }
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            for (const edge of frame.edges) {
                expect(ids).toContain(edge.sourceId);
                expect(ids).toContain(edge.targetId);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
