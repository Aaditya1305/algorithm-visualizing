/**
 * convex-bipartite-matching.test.ts – Optimality against brute-force matching,
 * matching validity, frame shape, pseudocode coverage, termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./convex-bipartite-matching";

type Interval = [string, number, number];
interface Input {
    left: string[];
    right: string[];
    intervals: Interval[];
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

/** Brute-force maximum matching by trying every assignment of left vertices. */
function bruteForce(data: Input): number {
    const allowed = new Map<string, number[]>();
    for (const [name, start, end] of data.intervals) {
        const slots: number[] = [];
        for (let j = start; j <= end && j < data.right.length; j += 1) {
            slots.push(j);
        }
        allowed.set(name, slots);
    }
    let best = 0;
    const used = new Set<number>();
    const visit = (index: number, size: number): void => {
        best = Math.max(best, size);
        if (index >= data.left.length) {
            return;
        }
        visit(index + 1, size);
        for (const slot of allowed.get(data.left[index] as string) ?? []) {
            if (!used.has(slot)) {
                used.add(slot);
                visit(index + 1, size + 1);
                used.delete(slot);
            }
        }
    };
    visit(0, 0);
    return best;
}

describe("ConvexBipartiteMatching", () => {
    it("matches the brute-force optimum", () => {
        expect(Number(lastFrame().meta.matchingSize)).toBe(bruteForce(input));
    });

    it("reports a valid matching inside the intervals", () => {
        const frame = lastFrame();
        const matches = frame.meta.matches as Record<string, string>;
        const usedRight = new Set<string>();
        for (const [name, slot] of Object.entries(matches)) {
            expect(input.left).toContain(name);
            expect(input.right).toContain(slot);
            expect(usedRight.has(slot)).toBe(false);
            usedRight.add(slot);
            const interval = input.intervals.find(([n]) => n === name);
            const index = input.right.indexOf(slot);
            expect(interval).toBeDefined();
            expect(index).toBeGreaterThanOrEqual(interval?.[1] ?? 0);
            expect(index).toBeLessThanOrEqual(interval?.[2] ?? -1);
        }
        expect(Object.keys(matches).length).toBe(Number(frame.meta.matchingSize));
    });

    it("is optimal on a graph where every left vertex competes for one slot", () => {
        const data: Input = {
            left: ["A", "B", "C"],
            right: ["1", "2"],
            intervals: [
                ["A", 0, 0],
                ["B", 0, 0],
                ["C", 0, 1],
            ],
        };
        expect(Number(lastFrame(data).meta.matchingSize)).toBe(bruteForce(data));
        expect(bruteForce(data)).toBe(2);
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
