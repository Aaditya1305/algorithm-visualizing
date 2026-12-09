/**
 * remove-boxes.test.ts – Exhaustive removal brute force, frame shape,
 * termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./remove-boxes";
import type { VisualFrame } from "@/types";

function bruteForce(boxes: number[]): number {
    const memo = new Map<string, number>();
    const go = (arr: number[]): number => {
        if (arr.length === 0) return 0;
        const key = arr.join(",");
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        let best = 0;
        let i = 0;
        while (i < arr.length) {
            let j = i;
            while (j < arr.length && arr[j] === arr[i]) j += 1;
            const length = j - i;
            const rest = [...arr.slice(0, i), ...arr.slice(j)];
            best = Math.max(best, length * length + go(rest));
            i = j;
        }
        memo.set(key, best);
        return best;
    };
    return go(boxes);
}

function checkFrames(frames: VisualFrame[], n: number): void {
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(n);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("RemoveBoxes", () => {
    it("matches exhaustive removal search on the default boxes", () => {
        const boxes = (mod.defaultInput as { boxes: number[] }).boxes;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, boxes.length);
        expect(frames[frames.length - 1]?.meta["answer"]).toBe(bruteForce(boxes));
    });

    it("matches brute force on small cases", () => {
        const cases: number[][] = [
            [1],
            [1, 1, 1],
            [1, 2, 1],
            [1, 2, 2, 1],
            [3, 1, 3, 1, 3],
            [2, 2, 1, 2, 2],
        ];
        for (const boxes of cases) {
            const frames = [...mod.run({ boxes })];
            checkFrames(frames, boxes.length);
            expect(frames[frames.length - 1]?.meta["answer"]).toBe(bruteForce(boxes));
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(first.map((frame) => frame.meta["value"] ?? null)).toEqual(
            second.map((frame) => frame.meta["value"] ?? null),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
