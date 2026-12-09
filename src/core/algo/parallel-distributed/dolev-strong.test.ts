/**
 * dolev-strong.test.ts - Agreement, validity, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dolev-strong";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((e) => e.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.directed).toBe(true);
        }
    });
}

describe("DolevStrong", () => {
    it("reaches agreement among correct processes", () => {
        const cases = [
            { n: 5, f: 1, senderFaulty: false },
            { n: 5, f: 1, senderFaulty: true },
            { n: 5, f: 2, senderFaulty: true },
            { n: 6, f: 2, senderFaulty: false },
        ];
        for (const testCase of cases) {
            const frames = [...mod.run({ ...testCase, value: 1 })];
            checkFrames(frames, testCase.n);
            const final = frames.at(-1)!;
            expect(final.meta["agreed"]).toBe(true);
            const decisions = (final.meta["decisions"] as number[]).slice(1);
            expect(new Set(decisions).size).toBe(1);
        }
    });

    it("honors validity for an honest sender", () => {
        for (const value of [0, 1]) {
            const frames = [...mod.run({ n: 5, f: 1, senderFaulty: false, value })];
            expect(frames.at(-1)!.meta["decided"]).toBe(value);
        }
    });

    it("finishes within f+1 rounds", () => {
        const frames = [...mod.run({ n: 5, f: 2, senderFaulty: true })];
        const maxRound = Math.max(...frames.map((f) => Number(f.meta["round"])));
        expect(maxRound).toBe(3);
    });

    it("references every pseudocode line at the default input", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(used.has(i)).toBe(true);
    });

    it("is deterministic and terminates cleanly", () => {
        const input = { n: 5, f: 1, senderFaulty: true };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
