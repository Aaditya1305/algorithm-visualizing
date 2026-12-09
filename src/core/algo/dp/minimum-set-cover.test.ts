/**
 * minimum-set-cover.test.ts – Exhaustive subset brute force, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./minimum-set-cover";
import type { VisualFrame } from "@/types";

interface Instance {
    universe: number;
    sets: number[][];
}

function bruteForce(instance: Instance): number {
    const { universe, sets } = instance;
    const full = (1 << universe) - 1;
    let best = Infinity;
    for (let choice = 0; choice < 1 << sets.length; choice += 1) {
        let covered = 0;
        let used = 0;
        for (let i = 0; i < sets.length; i += 1) {
            if ((choice & (1 << i)) === 0) continue;
            used += 1;
            for (const element of sets[i] ?? []) {
                if (element >= 0 && element < universe) covered |= 1 << element;
            }
        }
        if (covered === full) best = Math.min(best, used);
    }
    return Number.isFinite(best) ? best : -1;
}

function checkFrames(frames: VisualFrame[], universe: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(1 << universe);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MinimumSetCover", () => {
    it("matches exhaustive subset search on the default instance", () => {
        const instance = mod.defaultInput as Instance;
        const frames = [...mod.run(instance)];
        checkFrames(frames, instance.universe);
        expect(frames[frames.length - 1]?.meta["answer"]).toBe(bruteForce(instance));
    });

    it("matches brute force on random small instances and reports impossible covers", () => {
        const cases: Instance[] = [
            { universe: 3, sets: [[0], [1], [2]] },
            { universe: 4, sets: [[0, 1], [1, 2], [2, 3]] },
            { universe: 4, sets: [[0, 1, 2, 3]] },
            { universe: 5, sets: [[0, 2], [1, 3]] },
            { universe: 2, sets: [] },
        ];
        for (const instance of cases) {
            const frames = [...mod.run(instance)];
            checkFrames(frames, instance.universe);
            const answer = frames[frames.length - 1]?.meta["answer"];
            expect(answer ?? -1).toBe(bruteForce(instance));
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => frame.meta["cost"] ?? null)).toEqual(
            second.map((frame) => frame.meta["cost"] ?? null),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
