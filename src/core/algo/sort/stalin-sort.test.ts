import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./stalin-sort";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function reference(values: number[]): number[] {
    const out: number[] = [];
    for (const value of values) {
        if (out.length === 0 || value >= (out[out.length - 1] as number)) out.push(value);
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toEqual([]);
        expect(frame.meta).toBeTypeOf("object");
        for (const entity of frame.entities) {
            expect(entity.type).toBe("bar");
            expect(entity.id).toMatch(/^bar-\d+$/);
        }
    });
}

function referencedLines(frames: VisualFrame[]): Set<number> {
    return new Set(frames.map((frame) => frame.codeLineNumber as number));
}

describe("Stalin Sort", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(100);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = referencedLines(collect(mod.defaultInput));
        const total = mod.pseudocode?.length ?? 0;
        for (let line = 0; line < total; line += 1) expect(lines.has(line)).toBe(true);
    });

    it("keeps exactly the greedy nondecreasing subsequence", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const values = (mod.defaultInput as number[]).slice();
        expect(last.entities.map((entity) => Number(entity.label))).toEqual(reference(values));
        expect(last.meta.kept).toBe(reference(values).length);
    });

    it("is nondecreasing and a subsequence across random inputs", () => {
        let seed = 424242;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const n = 1 + (next() % 14);
            const values = Array.from({ length: n }, () => next() % 10);
            const frames = collect(values);
            checkFrames(frames);
            const out = (frames[frames.length - 1] as VisualFrame).entities.map((entity) =>
                Number(entity.label),
            );
            expect(out).toEqual(reference(values));
            for (let i = 1; i < out.length; i += 1) {
                expect(out[i]).toBeGreaterThanOrEqual(out[i - 1] as number);
            }
            // The output must be a subsequence of the input.
            let cursor = 0;
            for (const value of out) {
                while (cursor < values.length && values[cursor] !== value) cursor += 1;
                expect(cursor).toBeLessThan(values.length);
                cursor += 1;
            }
        }
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });

    it("handles an empty array", () => {
        const frames = collect([]);
        expect(frames.length).toBeGreaterThan(0);
        expect((frames[frames.length - 1] as VisualFrame).meta.kept).toBe(0);
    });
});
