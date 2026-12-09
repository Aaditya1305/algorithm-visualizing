/**
 * assembly-line-scheduling.test.ts – property and shape checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./assembly-line-scheduling";

interface Task {
    a: number[][];
    t: number[][];
    entry: number[];
    exit: number[];
}

function collect(): Generator<VisualFrame, void, unknown> {
    return mod.run(mod.defaultInput);
}

function lastFrame(): VisualFrame {
    let last: VisualFrame | undefined;
    for (const frame of collect()) {
        last = frame;
    }
    if (!last) {
        throw new Error("no frames");
    }
    return last;
}

function bruteForce(task: Task): number {
    const stations = task.a[0]?.length ?? 0;
    let best = Number.POSITIVE_INFINITY;
    for (let mask = 0; mask < 1 << stations; mask += 1) {
        let line = (mask & 1) === 1 ? 1 : 0;
        let cost = (task.entry[line] ?? 0) + (task.a[line]?.[0] ?? 0);
        for (let j = 1; j < stations; j += 1) {
            const nextLine = ((mask >> j) & 1) === 1 ? 1 : 0;
            cost += task.a[nextLine]?.[j] ?? 0;
            if (nextLine !== line) {
                cost += task.t[line]?.[j - 1] ?? 0;
            }
            line = nextLine;
        }
        cost += task.exit[line] ?? 0;
        best = Math.min(best, cost);
    }
    return best;
}

describe("AssemblyLineScheduling", () => {
    it("matches brute force over every line assignment", () => {
        const task = mod.defaultInput as Task;
        const answer = lastFrame().meta.answer;
        expect(typeof answer).toBe("number");
        expect(answer).toBe(bruteForce(task));
    });

    it("emits well-formed frames", () => {
        const frames = [...collect()];
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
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
