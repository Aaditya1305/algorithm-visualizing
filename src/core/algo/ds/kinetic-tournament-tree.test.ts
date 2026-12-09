/**
 * kinetic-tournament-tree.test.ts – Property checks for the kinetic tree.
 *
 * At every reported clock time the root winner must be the true minimum of all
 * lines. The reference evaluates each line independently with floating point
 * and compares with a tolerance.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kinetic-tournament-tree";

const input = mod.defaultInput as { lines: Array<[number, number]>; events: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function timeOf(label: unknown): number {
    const [n, d] = String(label).split("/");
    return Number(n) / Number(d ?? 1);
}

function naiveMin(t: number): number {
    return Math.min(...input.lines.map(([m, b]) => m * t + b));
}

describe("KineticTournamentTree", () => {
    it("keeps the root winner equal to the true minimum at every time", () => {
        const frames = drain();
        let previous = -Infinity;
        for (const frame of frames) {
            if (frame.meta.rootValue === null || frame.meta.rootValue === undefined) {
                continue;
            }
            const t = timeOf(frame.meta.time);
            expect(t).toBeGreaterThanOrEqual(previous - 1e-12);
            previous = t;
            expect(Number(frame.meta.rootValue)).toBeCloseTo(naiveMin(t), 9);
            const winner = Number(frame.meta.rootWinner);
            const line = input.lines[winner] as [number, number];
            expect(line[0] * t + line[1]).toBeCloseTo(Number(frame.meta.rootValue), 9);
        }
    });

    it("reports at least one event and a final winner", () => {
        const frames = drain();
        const last = frames.at(-1);
        expect(Number(last?.meta.events)).toBeGreaterThan(0);
        expect(last?.meta.finalWinner).toBeGreaterThanOrEqual(0);
    });

    it("handles parallel and duplicate lines", () => {
        const frames = drain({ lines: [[1, 0], [1, 5], [1, 0], [-1, 10]], events: 4 });
        for (const frame of frames) {
            if (frame.meta.rootValue === null || frame.meta.rootValue === undefined) {
                continue;
            }
            const t = timeOf(frame.meta.time);
            const expected = Math.min(1 * t + 0, 1 * t + 5, 1 * t + 0, -1 * t + 10);
            expect(Number(frame.meta.rootValue)).toBeCloseTo(expected, 9);
        }
    });

    it("emits well-formed frames", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
