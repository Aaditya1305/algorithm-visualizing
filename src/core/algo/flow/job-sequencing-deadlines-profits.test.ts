import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./job-sequencing-deadlines-profits";

interface Job {
    name: string;
    deadline: number;
    profit: number;
}

interface Task {
    jobs: Job[];
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every subset and keep the feasible ones. */
function oracle(task: Task): number {
    let best = 0;
    const n = task.jobs.length;
    for (let mask = 0; mask < 1 << n; mask += 1) {
        const chosen: Job[] = [];
        let profit = 0;
        for (let i = 0; i < n; i += 1) {
            if ((mask >> i) & 1) {
                chosen.push(task.jobs[i] as Job);
                profit += (task.jobs[i] as Job).profit;
            }
        }
        chosen.sort((a, b) => a.deadline - b.deadline);
        let feasible = true;
        chosen.forEach((job, index) => {
            if (job.deadline < index + 1) feasible = false;
        });
        if (feasible) best = Math.max(best, profit);
    }
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
    });
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Job Sequencing With Deadlines", () => {
    it("finds the optimal profit on the default input", () => {
        const task = mod.defaultInput as Task;
        const frames = collect(task);
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["profit"]).toBe(oracle(task));
    });

    it("matches brute force on random job sets", () => {
        const rand = seeded(47);
        for (let trial = 0; trial < 20; trial += 1) {
            const n = 1 + (trial % 7);
            const jobs = Array.from({ length: n }, (_, i) => ({
                name: String.fromCharCode(65 + i),
                deadline: Math.floor(rand() * (n + 1)),
                profit: 1 + Math.floor(rand() * 50),
            }));
            const task: Task = { jobs };
            const frames = collect(task);
            checkFrames(frames);
            const profit = frames[frames.length - 1]?.meta["profit"] as number;
            expect(profit).toBe(oracle(task));
            const scheduled = frames[frames.length - 1]?.meta["scheduled"] as string[];
            const chosen = scheduled.map((name) => jobs.find((j) => j.name === name) as Job);
            chosen.sort((a, b) => a.deadline - b.deadline);
            chosen.forEach((job, index) => {
                expect(job.deadline).toBeGreaterThanOrEqual(index + 1);
            });
        }
    });

    it("handles an empty job list", () => {
        const frames = collect({ jobs: [] });
        checkFrames(frames);
        expect(frames[frames.length - 1]?.meta["profit"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify(collect(mod.defaultInput));
        const second = JSON.stringify(collect(mod.defaultInput));
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
