/**
 * space-saving.test.ts – Frequency upper bounds, error bounds, counter-sum
 * invariant, frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./space-saving";

interface Input {
    stream: Array<string | number>;
    capacity: number;
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

function trueCounts(stream: Array<string | number>): Map<string, number> {
    const counts = new Map<string, number>();
    for (const item of stream) {
        const key = String(item);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

describe("SpaceSaving", () => {
    it("never underestimates a tracked item and respects the error bound", () => {
        const frame = lastFrame();
        const estimates = frame.meta.estimates as Record<string, number>;
        const errors = frame.meta.errors as Record<string, number>;
        const truth = trueCounts(input.stream);
        for (const [item, estimate] of Object.entries(estimates)) {
            const actual = truth.get(item) ?? 0;
            expect(estimate).toBeGreaterThanOrEqual(actual);
            expect(estimate - (errors[item] ?? 0)).toBeLessThanOrEqual(actual);
        }
    });

    it("bounds every untracked item by the smallest counter", () => {
        const frame = lastFrame();
        const estimates = frame.meta.estimates as Record<string, number>;
        const minCount = Number(frame.meta.minCount);
        const truth = trueCounts(input.stream);
        for (const [item, count] of truth) {
            if (estimates[item] === undefined) {
                expect(count).toBeLessThanOrEqual(minCount);
            }
        }
    });

    it("keeps the counter sum equal to the stream length", () => {
        const frame = lastFrame();
        const estimates = frame.meta.estimates as Record<string, number>;
        const total = Object.values(estimates).reduce((sum, value) => sum + value, 0);
        expect(total).toBe(input.stream.length);
        expect(Number(frame.meta.processed)).toBe(input.stream.length);
    });

    it("tracks the true heavy hitter", () => {
        const estimates = lastFrame().meta.estimates as Record<string, number>;
        const truth = trueCounts(input.stream);
        let heaviest = "";
        let best = -1;
        for (const [item, count] of truth) {
            if (count > best) {
                best = count;
                heaviest = item;
            }
        }
        expect(estimates[heaviest]).toBeDefined();
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            used.add(frame.codeLineNumber!);
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
        });
        expect([...used].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
