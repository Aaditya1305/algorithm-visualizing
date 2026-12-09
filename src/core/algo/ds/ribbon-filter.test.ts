/**
 * ribbon-filter.test.ts – Property checks for the ribbon filter.
 *
 * The key property of any approximate-membership filter is one-sided error:
 * every inserted key must be reported present, no matter what the table looks
 * like. Nonmembers may be reported either way, so only members are asserted.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ribbon-filter";

const input = mod.defaultInput as { keys: number[]; query: number; width: number; load: number };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function memberVerdicts(frames: VisualFrame[]): boolean[] {
    return frames
        .filter((frame) => frame.meta.member !== undefined)
        .map((frame) => Boolean(frame.meta.member));
}

describe("RibbonFilter", () => {
    it("has no false negatives for any inserted key", () => {
        for (const key of input.keys) {
            const frames = drain({ ...input, query: key });
            const verdicts = memberVerdicts(frames);
            expect(verdicts.length).toBeGreaterThan(0);
            expect(verdicts.every((verdict) => verdict)).toBe(true);
        }
    });

    it("reports a boolean verdict for a nonmember", () => {
        const verdicts = memberVerdicts(drain({ ...input, query: 4096 }));
        expect(verdicts.length).toBeGreaterThan(0);
        for (const verdict of verdicts) {
            expect(typeof verdict).toBe("boolean");
        }
    });

    it("keeps the table dimensions and solution shape consistent", () => {
        const frames = drain();
        const last = frames.at(-1);
        const m = Number(last?.meta.m);
        const columns = last?.meta.columns as number[];
        expect(columns.length).toBe(m);
        const limit = 1 << Number(last?.meta.fingerprintBits);
        expect(columns.every((value) => Number.isInteger(value) && value >= 0 && value < limit)).toBe(true);
        expect((last?.meta.keys as number[]).length).toBeLessThanOrEqual(input.keys.length);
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
