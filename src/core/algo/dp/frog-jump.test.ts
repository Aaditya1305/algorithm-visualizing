/**
 * frog-jump.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./frog-jump";

function canCross(positions: number[]): boolean {
    const sorted = [...positions].sort((a, b) => a - b);
    const index = new Map<number, number>();
    sorted.forEach((p, i) => index.set(p, i));
    const seen = new Set<string>(["0:1"]);
    const queue: Array<[number, number]> = [[0, 1]];
    while (queue.length > 0) {
        const [stone, jump] = queue.shift() ?? [0, 0];
        if (stone === sorted.length - 1) {
            return true;
        }
        for (const next of [jump - 1, jump, jump + 1]) {
            if (next <= 0) {
                continue;
            }
            const target = index.get((sorted[stone] ?? 0) + next);
            if (target === undefined) {
                continue;
            }
            const key = `${target}:${next}`;
            if (!seen.has(key)) {
                seen.add(key);
                queue.push([target, next]);
            }
        }
    }
    return false;
}

function collect(input: unknown = mod.defaultInput): Generator<VisualFrame, void, unknown> {
    return mod.run(input);
}

function lastFrame(input: unknown = mod.defaultInput): VisualFrame {
    let last: VisualFrame | undefined;
    for (const frame of collect(input)) {
        last = frame;
    }
    if (!last) {
        throw new Error("no frames");
    }
    return last;
}

describe("FrogJump", () => {
    it("matches brute-force reachability on several instances", () => {
        const cases = [
            (mod.defaultInput as { positions: number[] }).positions,
            [0, 2],
            [0, 1, 2, 3, 4, 5],
            [0, 1, 3, 4, 6, 8, 10, 13],
        ];
        for (const positions of cases) {
            const frame = lastFrame({ positions });
            expect(frame.meta.crossable).toBe(canCross(positions));
        }
    });

    it("emits well-formed frames", () => {
        const frames = [...collect()];
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect([...collect()].length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        const first = [...collect()].map((f) => f.description);
        const second = [...collect()].map((f) => f.description);
        expect(first).toEqual(second);
    });
});
