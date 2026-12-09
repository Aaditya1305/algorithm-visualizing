/**
 * elias-fano.test.ts – Property checks for Elias-Fano Encoding.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import eliasFano from "./elias-fano";

const input = eliasFano.defaultInput as {
    values: number[];
    universe: number;
    accesses: number[];
};

function collect(): VisualFrame[] {
    return [...eliasFano.run(eliasFano.defaultInput)];
}

/** Naive reference: sort the input and read the requested positions. */
function naive(): { sorted: number[]; accessed: number[] } {
    const sorted = [...input.values].sort((a, b) => a - b);
    const accessed = input.accesses
        .filter((i) => i >= 0 && i < sorted.length)
        .map((i) => sorted[i] ?? -1);
    return { sorted, accessed };
}

describe("EliasFano", () => {
    it("round-trips every value through the succinct encoding", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last?.meta.decoded).toEqual(naive().sorted);
    });

    it("decodes the requested accesses exactly like the naive array", () => {
        const decodedFromFrames = collect()
            .map((frame) => frame.meta.value)
            .filter((value): value is number => typeof value === "number");
        expect(decodedFromFrames).toEqual(naive().accessed);
    });

    it("keeps the upper vector monotone with exactly n ones", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const n = last?.meta.n as number;
        const upperLength = last?.meta.upperLength as number;
        const upperFrame = frames.find((frame) => frame.entities.some((e) => e.metadata.row === 1));
        expect(upperFrame).toBeDefined();
        const upper = (upperFrame?.entities ?? [])
            .filter((e) => e.metadata.row === 1)
            .sort((a, b) => Number(a.metadata.col) - Number(b.metadata.col))
            .map((e) => e.value as number);
        expect(upper.length).toBe(upperLength);
        expect(upper.filter((bit) => bit === 1).length).toBe(n);
        const ones = upper.flatMap((bit, pos) => (bit === 1 ? [pos] : []));
        for (let i = 1; i < ones.length; i += 1) {
            expect(ones[i] ?? 0).toBeGreaterThan(ones[i - 1] ?? 0);
        }
    });

    it("emits well-formed frames", () => {
        const frames = collect();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeTypeOf("object");
        });
    });

    it("terminates and is deterministic", () => {
        expect(collect().length).toBeLessThan(1000);
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
