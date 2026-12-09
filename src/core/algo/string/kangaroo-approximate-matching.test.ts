/** Correctness against brute-force mismatch counts, frame shape, termination, determinism. */
import { describe, expect, it } from "vitest";
import mod from "./kangaroo-approximate-matching";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

function brute(text: string, pattern: string, k: number): number[] {
    if (pattern.length === 0) return [];
    const hits: number[] = [];
    for (let i = 0; i + pattern.length <= text.length; i += 1) {
        let mismatches = 0;
        for (let j = 0; j < pattern.length; j += 1) {
            if (text[i + j] !== pattern[j]) mismatches += 1;
        }
        if (mismatches <= k) hits.push(i);
    }
    return hits;
}

function finalHits(frames: VisualFrame[]): number[] {
    return frames[frames.length - 1]!.meta["hits"] as number[];
}

describe("Kangaroo Approximate Matching", () => {
    const texts = ["GATTACAGATTACA", "AAAAAA", "ACGTACGT", "ABCDEFG", "", "A"];
    const patterns = ["", "A", "GATACA", "AAA", "ACGT", "ABC"];
    const budgets = [0, 1, 2, 3];

    for (const text of texts) {
        for (const pattern of patterns) {
            for (const k of budgets) {
                it(`matches brute force for ${JSON.stringify({ text, pattern, k })}`, () => {
                    const frames = [...mod.run({ text, pattern, k })];
                    checkFrames(frames);
                    expect(finalHits(frames)).toEqual(brute(text, pattern, k));
                });
            }
        }
    }

    it("never reports an alignment beyond the mismatch budget", () => {
        const frames = [...mod.run({ text: "GATTACAGATTACA", pattern: "GATACA", k: 1 })];
        const hits = finalHits(frames);
        for (const hit of hits) {
            let mismatches = 0;
            for (let j = 0; j < 6; j += 1)
                if ("GATTACAGATTACA"[hit + j] !== "GATACA"[j]) mismatches += 1;
            expect(mismatches).toBeLessThanOrEqual(1);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });
});
