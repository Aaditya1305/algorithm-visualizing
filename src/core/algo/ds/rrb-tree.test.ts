/**
 * rrb-tree.test.ts – Sequence check against a plain array, indexing,
 * frame shape, pseudocode coverage, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./rrb-tree";

interface Input {
    values: number[];
    pushes: number[];
    other: number[];
    queries: number[];
}

const input = mod.defaultInput as Input;

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function lastFrame(data: unknown = mod.defaultInput): VisualFrame {
    const frames = drain(data);
    return frames[frames.length - 1] as VisualFrame;
}

function reference(data: Input): number[] {
    return [...data.values, ...data.pushes, ...data.other];
}

describe("RrbTree", () => {
    it("builds, pushes, and concatenates exactly like an array", () => {
        const expected = reference(input);
        const frame = lastFrame();
        expect(String(frame.meta.sequence).split(",").filter(Boolean).map(Number)).toEqual(expected);
        expect(Number(frame.meta.size)).toBe(expected.length);
    });

    it("answers every index query from the logical sequence", () => {
        const expected = reference(input);
        const reported = drain()
            .filter((frame) => frame.meta.query !== undefined && frame.meta.result !== undefined)
            .map((frame) => ({ query: Number(frame.meta.query), result: frame.meta.result }));
        expect(reported.length).toBe(input.queries.length);
        for (const { query, result } of reported) {
            expect(result).toBe(
                query >= 0 && query < expected.length ? expected[query] : "null",
            );
        }
    });

    it("keeps the sequence consistent as versions are created", () => {
        const sequences = drain()
            .map((frame) => String(frame.meta.sequence))
            .filter((value) => value.length > 0);
        const expected = reference(input).join(",");
        expect(sequences[sequences.length - 1]).toBe(expected);
        // Every observed sequence is a prefix of the final one.
        for (const sequence of sequences) {
            expect(expected.startsWith(sequence)).toBe(true);
        }
    });

    it("handles an empty input", () => {
        const frame = lastFrame({ values: [], pushes: [], other: [], queries: [0] });
        expect(Number(frame.meta.size)).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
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
        expect(drain().length).toBeLessThan(2000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
