/**
 * dining-philosophers-hierarchy.test.ts - Fork exclusion, deadlock freedom,
 * completion, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./dining-philosophers-hierarchy";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(n);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
        }
    });
}

describe("Dining philosophers (resource hierarchy)", () => {
    it("lets every philosopher eat without deadlock", () => {
        for (const n of [3, 4, 5, 7]) {
            const frames = [...mod.run({ philosophers: n, meals: 2 })];
            checkFrames(frames, n);
            for (const frame of frames) {
                expect(frame.meta["deadlock"]).toBe(false);
                // Adjacent philosophers share a fork, so they cannot both eat.
                const phases = frame.meta["phases"] as number[];
                for (let i = 0; i < n; i += 1) {
                    if (phases[i] === 2) expect(phases[(i + 1) % n]).not.toBe(2);
                }
            }
            const final = frames[frames.length - 1]!.meta;
            expect(final["allDone"]).toBe(true);
            const counts = final["mealCounts"] as number[];
            for (const count of counts) expect(count).toBe(2);
        }
    });

    it("keeps fork holders consistent with the forks each philosopher reports", () => {
        const n = 5;
        const frames = [...mod.run({ philosophers: n, meals: 2 })];
        for (const frame of frames) {
            const holders = frame.meta["forkHolders"] as number[];
            for (let fork = 0; fork < n; fork += 1) {
                const owner = holders[fork] as number;
                if (owner < 0) continue;
                const node = frame.entities.find((entity) => entity.id === `phil-${owner}`);
                const forks = String(node?.metadata["forks"] ?? "")
                    .split(",")
                    .filter((value) => value.length > 0)
                    .map(Number);
                expect(forks).toContain(fork);
            }
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(second).toEqual(first);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
