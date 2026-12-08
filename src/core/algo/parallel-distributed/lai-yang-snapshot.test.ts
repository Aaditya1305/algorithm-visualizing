/**
 * lai-yang-snapshot.test.ts - Independent replay and cut-consistency check,
 * channel exactness, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lai-yang-snapshot";
import type { VisualFrame } from "@/types";

const TRACE = [
    { kind: "send", from: 0, to: 1, msg: 1 },
    { kind: "send", from: 1, to: 2, msg: 2 },
    { kind: "internal", at: 0 },
    { kind: "recv", from: 0, to: 1, msg: 1 },
    { kind: "send", from: 0, to: 2, msg: 3 },
    { kind: "recv", from: 1, to: 2, msg: 2 },
    { kind: "recv", from: 0, to: 2, msg: 3 },
    { kind: "send", from: 1, to: 0, msg: 4 },
    { kind: "recv", from: 1, to: 0, msg: 4 },
    { kind: "send", from: 0, to: 1, msg: 5 },
    { kind: "recv", from: 0, to: 1, msg: 5 },
    { kind: "send", from: 1, to: 2, msg: 6 },
    { kind: "recv", from: 1, to: 2, msg: 6 },
    { kind: "send", from: 2, to: 0, msg: 7 },
    { kind: "recv", from: 2, to: 0, msg: 7 },
] as const;

interface Message {
    from: number;
    to: number;
    msg: number;
    sendIndex: number;
    receiveIndex: number;
}

interface Replay {
    messages: Message[];
    finalCounts: number[];
}

/** Independent replay: send index is the sender's event count before the send. */
function replay(processes: number): Replay {
    const count = Array.from({ length: processes }, () => 0);
    const pending: Message[] = [];
    const messages: Message[] = [];
    for (const event of TRACE) {
        if (event.kind === "internal") {
            count[event.at]! += 1;
        } else if (event.kind === "send") {
            const record = { from: event.from, to: event.to, msg: event.msg, sendIndex: count[event.from]!, receiveIndex: -1 };
            messages.push(record);
            pending.push(record);
            count[event.from]! += 1;
        } else {
            const index = pending.findIndex(
                (record) => record.from === event.from && record.to === event.to && record.msg === event.msg,
            );
            const record = pending.splice(index, 1)[0]!;
            record.receiveIndex = count[event.to]!;
            count[event.to]! += 1;
        }
    }
    return { messages, finalCounts: count };
}

function checkFrames(frames: VisualFrame[], processes: number): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(processes * 2);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["recorded"] as number[]).toHaveLength(processes);
        expect(frame.meta["channels"] as number[][]).toHaveLength(processes);
    });
}

describe("Lai-Yang snapshot", () => {
    it("produces a consistent cut with exact channel contents", () => {
        const processes = 3;
        const { messages, finalCounts } = replay(processes);
        for (const snapshotAt of [0, 3, 8]) {
            const frames = [...mod.run({ snapshotAt })];
            checkFrames(frames, processes);
            const final = frames[frames.length - 1]!.meta;
            expect(final["complete"]).toBe(true);

            const cut = final["recorded"] as number[];
            const channels = final["channels"] as number[][];
            cut.forEach((value, i) => {
                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(finalCounts[i]!);
            });

            const expectedChannels: number[][] = Array.from({ length: processes }, () => []);
            for (const message of messages) {
                const sentBeforeCut = message.sendIndex < cut[message.from]!;
                const receivedBeforeCut = message.receiveIndex < cut[message.to]!;
                // No message may be received inside the cut but sent outside it.
                if (!sentBeforeCut) expect(receivedBeforeCut).toBe(false);
                if (sentBeforeCut && !receivedBeforeCut) expectedChannels[message.from]!.push(message.msg);
            }
            for (let i = 0; i < processes; i += 1) {
                expect([...channels[i]!].sort((a, b) => a - b)).toEqual(
                    [...expectedChannels[i]!].sort((a, b) => a - b),
                );
            }
        }
    });

    it("records the initiator state at the snapshot point", () => {
        const frames = [...mod.run({ snapshotAt: 3 })];
        const final = frames[frames.length - 1]!.meta;
        // Process 0 executed a send and an internal event before the snapshot.
        expect((final["recorded"] as number[])[0]).toBe(2);
        expect((final["channels"] as number[][])[1]).toEqual([4]);
    });

    it("turns every process red in the default trace", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        expect(final["allRed"]).toBe(true);
        expect((final["colors"] as string[]).every((color) => color === "red")).toBe(true);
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
