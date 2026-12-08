/**
 * lai-yang-snapshot.ts - Lai-Yang Consistent Snapshot
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chandy-Lamport needs FIFO channels so markers cannot overtake messages.
 * Lai-Yang removes that assumption by coloring the computation: a process is
 * white until it first learns that a snapshot is in progress, then red. Every
 * message carries the sender's color, a white process records its state the
 * moment it receives a red message, and a red process stores every white
 * message it receives in the channel state. The recorded local states plus the
 * stored white messages form a consistent cut even when messages overtake one
 * another.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This replays a fixed event trace of sends, receives, and internal steps on a
 * small set of processes. It assumes reliable, non-duplicating delivery and
 * models state as an event counter. It does not model process crashes, message
 * loss, or repeated snapshots.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events) to replay the trace
 *   Space: O(processes + messages) for colors, states, and channel queues
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show each process's event count and color, then each channel size.
 *   - A red process is green; a white process is grey; the active one is yellow.
 *   - meta exposes the colors, recorded states, and channel contents.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Color = "white" | "red";

interface TraceEvent {
    kind: "send" | "recv" | "internal";
    from?: number;
    to?: number;
    msg?: number;
    at?: number;
}

interface MessageRecord {
    from: number;
    to: number;
    msg: number;
    color: Color;
    sendIndex: number;
    receiveIndex: number;
}

interface SnapshotInput {
    processes?: number;
    trace?: TraceEvent[];
    snapshotAt?: number;
    initiator?: number;
}

const DEFAULT_TRACE: TraceEvent[] = [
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
];

function makeBars(
    processes: number,
    count: number[],
    color: Color[],
    channels: number[][],
    active: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < processes; i += 1) {
        const state: EntityState = i === active ? "comparing" : color[i] === "red" ? "sorted" : "idle";
        entities.push({
            id: `proc-${i}`,
            type: "bar" as const,
            label: `P${i} ${color[i]} c=${count[i]}`,
            value: count[i] ?? 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, role: "process", color: color[i] ?? "white", count: count[i] ?? 0 },
        });
    }
    for (let i = 0; i < processes; i += 1) {
        entities.push({
            id: `chan-${i}`,
            type: "bar" as const,
            label: `in ${i}: ${channels[i]?.length ?? 0}`,
            value: channels[i]?.length ?? 0,
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, role: "channel", size: channels[i]?.length ?? 0 },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SnapshotInput | null) ?? {};
    const processes = Math.max(1, Math.min(8, Math.floor(Number(task.processes ?? 3)) || 3));
    const rawTrace = Array.isArray(task.trace) && task.trace.length > 0 ? task.trace : DEFAULT_TRACE;
    const trace: TraceEvent[] = rawTrace
        .filter((event) => event && typeof event.kind === "string")
        .map((event) => ({
            kind: event.kind,
            from: Number.isFinite(Number(event.from)) ? Math.floor(Number(event.from)) : undefined,
            to: Number.isFinite(Number(event.to)) ? Math.floor(Number(event.to)) : undefined,
            msg: Number.isFinite(Number(event.msg)) ? Math.floor(Number(event.msg)) : undefined,
            at: Number.isFinite(Number(event.at)) ? Math.floor(Number(event.at)) : undefined,
        }))
        .filter((event) => {
            if (event.kind === "internal") return (event.at ?? -1) >= 0 && (event.at ?? -1) < processes;
            return (
                (event.from ?? -1) >= 0 &&
                (event.from ?? -1) < processes &&
                (event.to ?? -1) >= 0 &&
                (event.to ?? -1) < processes
            );
        });
    const snapshotAt = Math.max(0, Math.min(trace.length, Math.floor(Number(task.snapshotAt ?? 3))));
    const initiator = Math.max(0, Math.min(processes - 1, Math.floor(Number(task.initiator ?? 0))));

    const count: number[] = Array.from({ length: processes }, () => 0);
    const color: Color[] = Array.from({ length: processes }, () => "white");
    const recorded: number[] = Array.from({ length: processes }, () => -1);
    const channels: number[][] = Array.from({ length: processes }, () => []);
    const pending: MessageRecord[] = [];
    let step = 0;

    const meta = (eventIndex: number, kind: string, active: number) => ({
        processes,
        eventIndex,
        kind,
        snapshotAt,
        initiator,
        colors: color.slice(),
        recorded: recorded.slice(),
        counts: count.slice(),
        channels: channels.map((channel) => channel.slice()),
        pending: pending.length,
        allRed: color.every((entry) => entry === "red"),
    });

    yield {
        stepNumber: step,
        entities: makeBars(processes, count, color, channels, -1),
        edges: [],
        description: `Initialize ${processes} white process(es) with empty recorded states and empty channels.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(-1, "init", -1),
    };
    step += 1;

    if (snapshotAt === 0) {
        color[initiator] = "red";
        recorded[initiator] = count[initiator] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(processes, count, color, channels, initiator),
            edges: [],
            description: `Initiator ${initiator} records its state ${recorded[initiator]} and turns red before any event.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta(-1, "snapshot", initiator),
        };
        step += 1;
    }

    for (let eventIndex = 0; eventIndex < trace.length; eventIndex += 1) {
        if (eventIndex === snapshotAt && snapshotAt !== 0) {
            color[initiator] = "red";
            recorded[initiator] = count[initiator] ?? 0;
            yield {
                stepNumber: step,
                entities: makeBars(processes, count, color, channels, initiator),
                edges: [],
                description: `Initiator ${initiator} records its state ${recorded[initiator]} and turns red before event ${eventIndex}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: meta(eventIndex - 1, "snapshot", initiator),
            };
            step += 1;
        }

        const event = trace[eventIndex]!;
        if (event.kind === "internal") {
            const at = event.at ?? 0;
            count[at] = (count[at] ?? 0) + 1;
            continue;
        }

        const from = event.from ?? 0;
        const to = event.to ?? 0;
        if (event.kind === "send") {
            const msg = event.msg ?? eventIndex;
            pending.push({ from, to, msg, color: color[from] ?? "white", sendIndex: count[from] ?? 0, receiveIndex: -1 });
            count[from] = (count[from] ?? 0) + 1;
            yield {
                stepNumber: step,
                entities: makeBars(processes, count, color, channels, from),
                edges: [],
                description: `Process ${from} sends message ${msg} tagged ${color[from]}; pending messages: ${pending.length}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: meta(eventIndex, "send", from),
            };
            step += 1;
            continue;
        }

        const msg = event.msg;
        const pendingIndex = pending.findIndex(
            (record) => record.from === from && record.to === to && record.msg === msg,
        );
        if (pendingIndex < 0) continue;
        const record = pending.splice(pendingIndex, 1)[0]!;
        record.receiveIndex = count[to] ?? 0;

        let line = 6;
        let description = "";
        if (color[to] === "white" && record.color === "white") {
            line = 3;
            description = `Process ${to} is white and message ${record.msg} is white, so it is handled normally.`;
        } else if (color[to] === "white" && record.color === "red") {
            recorded[to] = count[to] ?? 0;
            color[to] = "red";
            line = 4;
            description = `Process ${to} is white and message ${record.msg} is red: record state ${recorded[to]} and turn red.`;
        } else if (color[to] === "red" && record.color === "white") {
            channels[from]?.push(record.msg);
            line = 5;
            description = `Process ${to} is red and message ${record.msg} is white: store it in channel ${from}.`;
        } else {
            line = 6;
            description = `Process ${to} is red and message ${record.msg} is red: deliver it normally.`;
        }
        count[to] = (count[to] ?? 0) + 1;

        yield {
            stepNumber: step,
            entities: makeBars(processes, count, color, channels, to),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: meta(eventIndex, "recv", to),
        };
        step += 1;
    }

    // Any still-undelivered white message belongs to its channel at the cut.
    for (const record of pending) {
        if (record.color === "white") channels[record.from]?.push(record.msg);
    }
    pending.length = 0;

    const complete = color.every((entry) => entry === "red");
    yield {
        stepNumber: step,
        entities: makeBars(processes, count, color, channels, -1),
        edges: [],
        description: complete
            ? `Snapshot complete: every process is red and the channel states hold ${channels.reduce((sum, channel) => sum + channel.length, 0)} in-transit message(s).`
            : "Snapshot incomplete: some process never learned that the snapshot started.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...meta(trace.length - 1, "done", -1), complete },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "To snapshot a running system you cannot freeze it. Instead let processes keep working but mark them: once a process hears that a snapshot is underway it records its own state and starts coloring everything it sends afterward. Messages sent before the mark are white and messages after are red. If a red process receives a white message, that message was in flight when the snapshot began, so it is saved as part of the channel state. The union of recorded states and saved messages is a cut that no message crosses backward.",
        invariants: [
            "A process records its state exactly once, when it first turns red.",
            "Every message sent before the sender's cut is either received before the receiver's cut or stored in a channel.",
            "No message sent at or after the sender's cut is received before the receiver's cut.",
            "Colors only change from white to red, so the process terminates.",
        ],
        correctness:
            "Define the cut c_i as the number of events process i had executed when it turned red. Take any message m sent by i and received by j. If its send index is below c_i then i was white when it sent m. If j received it before c_j it is inside j's recorded state; otherwise j was already red and the algorithm stores m in the channel, so the message is represented exactly once. If its send index is at least c_i then the send happened after i's cut, and because m cannot be received before it is sent the receive index is also at least c_j. Hence no message is received in the cut but sent outside it, which is exactly the consistency condition. Since colors are monotone and every process eventually learns about the snapshot in a connected system, the cut is well defined and the algorithm terminates.",
        complexityRationale:
            "The trace is replayed once, and each event does constant work apart from appending to a channel. Colors and recorded states are O(processes), the pending and channel messages are O(messages), and the visual frame copies those small arrays, so the space is linear in the number of processes plus messages.",
        uses: [
            "Checkpointing distributed computations without stopping them",
            "Debugging and replaying concurrent systems",
            "Building consistent global states for distributed monitoring",
        ],
        references: [
            "Lai and Yang, On distributed snapshots, 1987",
            "Chandy and Lamport, Distributed snapshots: determining global states of distributed systems, 1985",
            "Mattern, Efficient algorithms for distributed snapshots and global virtual time approximation, 1993",
        ],
        workedExample:
            "Process 0 starts the snapshot. Later it sends a red message to 2, which is still white, so 2 records its state and turns red. Meanwhile process 1, still white, sends a white message to 0. Since 0 is already red, that message is stored in channel 1. The resulting cut consists of 0's early state, 1's later state, 2's state at the red message, and the saved message in channel 1: no message crosses the cut backward.",
    },
    id: "lai-yang-snapshot",
    name: "Lai-Yang Snapshot",
    category: "parallel-distributed",
    complexity: { time: "O(events)", space: "O(processes + messages)" },
    defaultInput: {},
    visualType: "array",
    run,
    pseudocode: [
        "initialize every process white with an empty recorded state and empty channels",
        "the initiator records its state and turns red",
        "tag each outgoing message with the sender's current color and state",
        "a white process that receives a white message handles it normally",
        "a white process that receives a red message records its state and turns red",
        "a red process saves every white message it receives in the incoming channel",
        "red messages are delivered normally",
        "done when every process is red and no white message is still in transit",
    ],
};

export default module;
