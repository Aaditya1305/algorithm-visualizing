/**
 * bottleneck-assignment.test.ts - Permutation brute force, frame shape,
 * termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./bottleneck-assignment";
import type { VisualFrame } from "@/types";

interface Input {
    workers?: string[];
    jobs?: string[];
    cost?: number[][];
}

const defaults: Required<Input> = {
    workers: ["A", "B", "C"],
    jobs: ["1", "2", "3"],
    cost: [
        [4, 1, 3],
        [2, 0, 5],
        [3, 2, 2],
    ],
};

function bruteForce(input: Required<Input>): number {
    const n = Math.min(input.workers.length, input.jobs.length);
    let best = Number.POSITIVE_INFINITY;
    const used = new Set<number>();
    const recurse = (worker: number, worst: number): void => {
        if (worker === n) {
            best = Math.min(best, worst);
            return;
        }
        for (let job = 0; job < input.jobs.length; job += 1) {
            if (used.has(job)) continue;
            used.add(job);
            recurse(
                worker + 1,
                Math.max(worst, input.cost[worker]?.[job] ?? Number.POSITIVE_INFINITY),
            );
            used.delete(job);
        }
    };
    recurse(0, 0);
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Bottleneck assignment", () => {
    it("matches the brute-force permutation optimum", () => {
        const frames = [...mod.run(defaults)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last.meta["bottleneck"]).toBe(bruteForce(defaults));
    });

    it("reports a permutation whose worst pair equals the bottleneck", () => {
        const frames = [...mod.run(defaults)];
        const last = frames[frames.length - 1];
        const pairs = String(last.meta["assignment"]).split(",").filter(Boolean);
        const seenWorkers = new Set<string>();
        const seenJobs = new Set<string>();
        let worst = 0;
        for (const pair of pairs) {
            const [worker, job] = pair.split("-") as [string, string];
            const w = defaults.workers.indexOf(worker);
            const j = defaults.jobs.indexOf(job);
            expect(w).toBeGreaterThanOrEqual(0);
            expect(j).toBeGreaterThanOrEqual(0);
            expect(seenWorkers.has(worker)).toBe(false);
            expect(seenJobs.has(job)).toBe(false);
            seenWorkers.add(worker);
            seenJobs.add(job);
            worst = Math.max(worst, defaults.cost[w]?.[j] ?? Number.POSITIVE_INFINITY);
        }
        expect(seenWorkers.size).toBe(Math.min(defaults.workers.length, defaults.jobs.length));
        expect(worst).toBe(last.meta["bottleneck"]);
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(seen.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect([...mod.run(defaults)]).toEqual([...mod.run(defaults)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
