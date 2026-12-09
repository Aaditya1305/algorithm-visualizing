/**
 * time-window-shortest-path.test.ts - Relaxation fixed point, path brute
 * force, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./time-window-shortest-path";
import type { VisualFrame } from "@/types";

interface Input {
    vertices?: string[];
    windows?: Record<string, [number, number]>;
    edges?: Array<[string, string, number]>;
    start?: string;
    target?: string;
}

const defaults: Required<Input> = {
    vertices: ["A", "B", "C", "D"],
    windows: { A: [0, 10], B: [2, 8], C: [5, 12], D: [0, 20] },
    edges: [
        ["A", "B", 1],
        ["A", "C", 6],
        ["B", "C", 1],
        ["B", "D", 10],
        ["C", "D", 3],
    ],
    start: "A",
    target: "D",
};

function windowOf(input: Required<Input>, vertex: string): [number, number] {
    return input.windows[vertex] ?? [0, Number.POSITIVE_INFINITY];
}

function reference(input: Required<Input>): number {
    const arrival = new Map(input.vertices.map((vertex) => [vertex, Number.POSITIVE_INFINITY]));
    const [open, close] = windowOf(input, input.start);
    arrival.set(
        input.start,
        Math.max(0, open) <= close ? Math.max(0, open) : Number.POSITIVE_INFINITY,
    );
    for (let iteration = 0; iteration < input.vertices.length; iteration += 1) {
        let changed = false;
        for (const [a, b, weight] of input.edges) {
            const from = arrival.get(a) as number;
            if (!Number.isFinite(from)) continue;
            const [openB, closeB] = windowOf(input, b);
            let candidate = from + weight;
            if (candidate < openB) candidate = openB;
            if (candidate <= closeB && candidate < (arrival.get(b) as number)) {
                arrival.set(b, candidate);
                changed = true;
            }
        }
        if (!changed) break;
    }
    return arrival.get(input.target) as number;
}

function pathBruteForce(input: Required<Input>): number {
    let best = Number.POSITIVE_INFINITY;
    const visit = (vertex: string, time: number, seen: Set<string>): void => {
        if (vertex === input.target) {
            best = Math.min(best, time);
            return;
        }
        if (time >= best) return;
        for (const [a, b, weight] of input.edges) {
            if (a !== vertex || seen.has(b)) continue;
            const [open, close] = windowOf(input, b);
            let candidate = time + weight;
            if (candidate < open) candidate = open;
            if (candidate > close) continue;
            seen.add(b);
            visit(b, candidate, seen);
            seen.delete(b);
        }
    };
    const [open, close] = windowOf(input, input.start);
    const startTime = Math.max(0, open);
    if (startTime <= close) visit(input.start, startTime, new Set([input.start]));
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Time-window shortest path", () => {
    it("agrees with a relaxation fixed point", () => {
        const frames = [...mod.run(defaults)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last.meta["arrivalTarget"]).toBe(reference(defaults));
    });

    it("agrees with a simple-path brute force", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        expect(last.meta["arrivalTarget"]).toBe(pathBruteForce(defaults));
    });

    it("respects every window on the accepted route", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        const arrival = last.meta["arrivalTarget"] as number;
        expect(arrival).toBeGreaterThanOrEqual(windowOf(defaults, defaults.target)[0]);
        expect(arrival).toBeLessThanOrEqual(windowOf(defaults, defaults.target)[1]);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(defaults)]).toEqual([...mod.run(defaults)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
