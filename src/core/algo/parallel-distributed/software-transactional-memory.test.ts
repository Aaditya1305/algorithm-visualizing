/** software-transactional-memory.test.ts - Serializability oracle, lock hygiene, frame shape. */

import { describe, expect, it } from "vitest";
import mod, { replayStm, type StmEvent } from "./software-transactional-memory";
import type { VisualFrame } from "@/types";

function makeStream(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state;
    };
}

function checkFrames(frames: VisualFrame[], cells: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength((cells + 1) * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function verifySchedule(initial: number[], events: StmEvent[]): void {
    const { steps, commits } = replayStm(initial, events);
    expect(steps.length).toBeGreaterThan(0);
    const model = [...initial];
    for (const commit of commits) {
        for (const read of commit.reads) {
            expect(read.value).toBe(model[read.cell]);
        }
        for (const [cell, value] of commit.writes) model[cell] = value;
    }
    const final = steps[steps.length - 1];
    expect(final?.memory.map((cell) => cell.value)).toEqual(model);
    expect(final?.committed).toBe(commits.length);

    const versions = new Array<number>(initial.length).fill(0);
    let globalVersion = 0;
    for (const step of steps) {
        expect(step.globalVersion).toBeGreaterThanOrEqual(globalVersion);
        globalVersion = step.globalVersion;
        step.memory.forEach((cell, index) => {
            expect(cell.version).toBeGreaterThanOrEqual(versions[index] ?? 0);
            versions[index] = cell.version;
        });
        if (step.phase !== "lock" && step.phase !== "validate") {
            expect(step.memory.every((cell) => cell.lock === null)).toBe(true);
        }
    }
    const publishing = commits.filter((commit) => !commit.readOnly).length;
    expect(final?.globalVersion).toBe(publishing);
}

const DEFAULT_EVENTS: StmEvent[] = [
    { txn: 0, op: "begin" },
    { txn: 0, op: "read", cell: 0 },
    { txn: 1, op: "begin" },
    { txn: 1, op: "read", cell: 0 },
    { txn: 1, op: "write", cell: 0, value: 120 },
    { txn: 1, op: "commit" },
    { txn: 0, op: "write", cell: 0, value: 90 },
    { txn: 0, op: "commit" },
    { txn: 0, op: "begin" },
    { txn: 0, op: "read", cell: 0 },
    { txn: 0, op: "write", cell: 0, value: 90 },
    { txn: 0, op: "commit" },
    { txn: 2, op: "begin" },
    { txn: 2, op: "read", cell: 1 },
    { txn: 3, op: "begin" },
    { txn: 3, op: "write", cell: 1, value: 70 },
    { txn: 3, op: "commit" },
    { txn: 2, op: "read", cell: 1 },
    { txn: 2, op: "begin" },
    { txn: 2, op: "read", cell: 1 },
    { txn: 2, op: "commit" },
];

describe("Software transactional memory", () => {
    it("is serializable on the default conflict-and-retry schedule", () => {
        verifySchedule([100, 100], DEFAULT_EVENTS);
        const { commits } = replayStm([100, 100], DEFAULT_EVENTS);
        expect(commits.map((commit) => commit.txn)).toEqual([1, 0, 3, 2]);
        expect(commits.filter((commit) => commit.readOnly)).toHaveLength(1);
    });

    it("stays serializable on many deterministic random schedules", () => {
        const next = makeStream(90210);
        const ops = ["begin", "read", "write", "commit"] as const;
        for (let trial = 0; trial < 60; trial += 1) {
            const cells = 2 + (next() % 4);
            const initial = Array.from({ length: cells }, () => next() % 50);
            const events: StmEvent[] = Array.from({ length: 20 + (next() % 40) }, () => ({
                txn: next() % 4,
                op: ops[next() % ops.length] ?? "read",
                cell: next() % cells,
                value: next() % 100,
            }));
            verifySchedule(initial, events);
            const first = replayStm(initial, events);
            const second = replayStm(initial, events);
            expect(first).toEqual(second);
        }
    });

    it("emits well-formed frames, references every line, is deterministic, and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, 2);
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["committed"]).toBe(4);
        expect(final?.["aborted"]).toBe(2);
        expect(final?.["globalVersion"]).toBe(3);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(frames.length);
        expect(generator.next().done).toBe(true);
        expect([...mod.run(mod.defaultInput)]).toEqual(frames);
    });
});
