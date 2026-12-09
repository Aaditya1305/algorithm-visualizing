/**
 * kinetic-heap.test.ts – Property checks for the kinetic heap.
 *
 * The defining property is exactness in time: at every frame's timestamp the
 * root value must equal the brute-force minimum of the moving items.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./kinetic-heap";

const input = mod.defaultInput as {
    items: Array<[number, number]>;
    horizon: number;
    maxEvents: number;
};

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function bruteMinimum(items: Array<[number, number]>, time: number): number {
    return Math.min(...items.map(([a, b]) => a + b * time));
}

describe("KineticHeap", () => {
    it("matches the brute-force minimum at every frame time", () => {
        for (const frame of drain()) {
            const time = Number(frame.meta.time);
            const reported = Number(frame.meta.minValue);
            expect(reported).toBeCloseTo(bruteMinimum(input.items, time), 2);
        }
    });

    it("never moves backwards in time", () => {
        let previous = -Infinity;
        for (const frame of drain()) {
            const time = Number(frame.meta.time);
            expect(time).toBeGreaterThanOrEqual(previous - 1e-9);
            previous = time;
        }
    });

    it("emits well-formed frames with resolvable edges", () => {
        const frames = drain();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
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
        expect(drain().length).toBeLessThan(200);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        expect(JSON.stringify(drain({ ...input, horizon: 1000 }))).toBe(
            JSON.stringify(drain({ ...input, horizon: 1000 })),
        );
    });
});
