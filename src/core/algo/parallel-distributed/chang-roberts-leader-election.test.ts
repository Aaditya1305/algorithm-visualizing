/**
 * chang-roberts-leader-election.test.ts - Leader oracle, message bound,
 * frame shape, determinism, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./chang-roberts-leader-election";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(new Set(frame.entities.map((entity) => entity.id)).size).toBe(n);
        expect(frame.edges.length).toBe(n >= 2 ? n : 0);
        expect(frame.edges.every((edge) => edge.directed)).toBe(true);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function runIds(ids: number[]): VisualFrame[] {
    return [...mod.run({ ids })];
}

describe("ChangRobertsElection", () => {
    it("elects the process with the largest identifier", () => {
        const cases = [
            [2, 5, 1, 4, 3],
            [1, 2, 3, 4, 5],
            [5, 4, 3, 2, 1],
            [7, 2],
            [3, 9, 1, 8, 4, 6],
        ];
        for (const ids of cases) {
            const frames = runIds(ids);
            checkFrames(frames, ids.length);
            const last = frames[frames.length - 1]!;
            expect(last.meta["leader"]).toBe(ids.indexOf(Math.max(...ids)));
            expect(last.meta["leader"]).toBe(last.meta["expectedLeader"]);
        }
    });

    it("uses at most n squared messages", () => {
        const ids = [4, 8, 2, 7, 1, 6, 3, 5];
        const frames = runIds(ids);
        const last = frames[frames.length - 1]!;
        expect(Number(last.meta["processed"])).toBeLessThanOrEqual(ids.length * ids.length);
        expect(Number(last.meta["processed"])).toBeGreaterThanOrEqual(ids.length);
    });

    it("is deterministic across repeated runs", () => {
        const input = { ids: [6, 2, 8, 3, 7] };
        expect([...mod.run(input)]).toEqual([...mod.run(input)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
