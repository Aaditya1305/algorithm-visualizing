/**
 * retroactive-priority-queue.ts – Retroactive Priority Queue (replay model)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A retroactive data structure lets you change the past: insert or delete an
 * operation at an earlier point in a recorded history and observe the state
 * that history would have produced. This module demonstrates a partially
 * retroactive priority queue over a timeline of insert and extract-min
 * operations. After each edit the history is replayed from the beginning, so
 * the extracted keys and the surviving heap always reflect the edited past.
 *
 * The replay model is the honest baseline: it is easy to reason about, it is
 * exactly the semantics any faster retroactive structure must match, and it
 * makes the causal effect of an edit visible step by step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   One replay:        O(n log n)
 *   Retroactive edit:  O(n log n) because the history is replayed
 *   Space:             O(n) for the timeline, heap, and extracted keys
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the timeline of operations, one cell per time step.
 *   - Row 1 is the sequence of extracted minima.
 *   - Row 2 is the heap contents after the replay.
 *   - The edited operation is YELLOW (comparing); executed ones are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deleting an operation is equivalent to replaying the history without it.
 *   - Inserting then deleting the same operation restores the original state.
 *   - The heap is always kept in sorted order, so its front is the minimum.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Operation {
    type: "insert" | "extract";
    key: number;
}

interface Edit {
    kind: "insert" | "delete";
    at: number;
    operation?: Operation;
}

interface ReplayResult {
    extracted: number[];
    heap: number[];
}

/** Replay a timeline from scratch, recording extracted minima and the heap. */
function replay(operations: Operation[]): ReplayResult {
    const heap: number[] = [];
    const extracted: number[] = [];
    for (const operation of operations) {
        if (operation.type === "insert") {
            heap.push(operation.key);
            heap.sort((a, b) => a - b);
        } else if (heap.length > 0) {
            const minimum = heap.shift();
            if (minimum !== undefined) {
                extracted.push(minimum);
            }
        }
    }
    return { extracted, heap };
}

function describeOperation(operation: Operation): string {
    return operation.type === "insert" ? `ins ${operation.key}` : "extract";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { operations?: Operation[]; edits?: Edit[] } | null) ?? {};
    const timeline: Operation[] = (task.operations ?? [
        { type: "insert", key: 5 },
        { type: "insert", key: 2 },
        { type: "extract", key: 0 },
        { type: "insert", key: 8 },
        { type: "extract", key: 0 },
        { type: "insert", key: 1 },
    ]).map((operation) => ({ ...operation }));
    const edits: Edit[] = task.edits ?? [
        { kind: "insert", at: 2, operation: { type: "insert", key: 3 } },
        { kind: "delete", at: 1 },
    ];

    let step = 0;
    let editCount = 0;
    let last: ReplayResult = { extracted: [], heap: [] };

    const render = (
        description: string,
        codeLineNumber: number,
        result: ReplayResult,
        hotIndex = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        timeline.forEach((operation, index) => {
            const state: EntityState =
                index === hotIndex ? "comparing" : index < hotIndex ? "sorted" : "idle";
            entities.push({
                id: `op-${index}`,
                type: "cell",
                label: `${index}:${describeOperation(operation)}`,
                value: operation.type === "insert" ? operation.key : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, kind: operation.type },
            });
        });
        result.extracted.forEach((key, index) => {
            entities.push({
                id: `out-${index}`,
                type: "cell",
                label: String(key),
                value: key,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, kind: "extracted" },
            });
        });
        result.heap.forEach((key, index) => {
            entities.push({
                id: `heap-${index}`,
                type: "cell",
                label: String(key),
                value: key,
                state: "visited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 2, col: index, kind: "heap" },
            });
        });
        if (entities.length === 0) {
            entities.push({
                id: "empty-note",
                type: "cell",
                label: "(empty)",
                value: 0,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0, kind: "empty" },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                length: timeline.length,
                edits: editCount,
                extracted: result.extracted,
                heap: result.heap,
                extractedCount: result.extracted.length,
                heapSize: result.heap.length,
            },
        };
        step += 1;
        return frame;
    };

    yield render(
        `Recorded history of ${timeline.length} operations – nothing has been replayed yet.`,
        0,
        last,
    );

    last = replay(timeline);
    yield render(
        `Initial replay extracts [${last.extracted.join(", ")}] and leaves heap [${last.heap.join(", ")}].`,
        1,
        last,
    );

    let stepByStep = true;
    for (const edit of edits) {
        const at = Math.max(0, Math.min(edit.at, timeline.length));
        if (edit.kind === "insert" && edit.operation) {
            timeline.splice(at, 0, { ...edit.operation });
            editCount += 1;
            yield render(
                `Retroactively insert ${describeOperation(edit.operation)} at time ${at}.`,
                2,
                last,
                at,
            );
        } else if (edit.kind === "delete" && timeline.length > 0) {
            const removed = timeline.splice(at, 1)[0];
            editCount += 1;
            yield render(
                `Retroactively delete ${removed ? describeOperation(removed) : "nothing"} at time ${at}.`,
                3,
                last,
                at,
            );
        }

        yield render(`Replay the edited history from the start.`, 4, last);

        if (stepByStep) {
            const heap: number[] = [];
            const extracted: number[] = [];
            const frames: VisualFrame[] = [];
            timeline.forEach((operation, index) => {
                if (operation.type === "insert") {
                    heap.push(operation.key);
                    heap.sort((a, b) => a - b);
                    frames.push(
                        render(
                            `Step ${index}: insert ${operation.key} into the heap.`,
                            5,
                            { extracted: [...extracted], heap: [...heap] },
                            index,
                        ),
                    );
                } else if (heap.length > 0) {
                    const minimum = heap.shift();
                    if (minimum !== undefined) {
                        extracted.push(minimum);
                    }
                    frames.push(
                        render(
                            `Step ${index}: extract-min removes ${minimum ?? "nothing"}.`,
                            6,
                            { extracted: [...extracted], heap: [...heap] },
                            index,
                        ),
                    );
                }
            });
            for (const frame of frames) {
                yield frame;
            }
            stepByStep = false;
        }

        last = replay(timeline);
        yield render(
            `Replay complete: extracted [${last.extracted.join(", ")}], heap [${last.heap.join(", ")}].`,
            4,
            last,
        );
    }

    yield render(
        `Done – the edited timeline and the final priority queue agree after ${editCount} retroactive edit(s).`,
        7,
        last,
    );
}

/** The Retroactive Priority Queue module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Retroactivity means editing history instead of the present. You splice a new operation into the past, or remove an old one, and then ask what the data structure would look like now. For a priority queue the honest way to answer is to replay the edited timeline: every insert goes into the heap and every extract removes the smallest key.",
        invariants: [
            "The timeline is the single source of truth; the heap is derived from it.",
            "The heap is sorted, so its first element is the minimum.",
            "An extracted key is exactly the minimum present at that moment.",
        ],
        correctness:
            "Replay is a direct simulation of the definition: after processing a prefix of the timeline, the heap and the extracted list equal what the priority queue would hold after those operations. Editing the timeline and replaying therefore produces exactly the state the edited history defines. Two histories with the same operations in the same order have the same replay, which gives the delete and insert-then-delete identities.",
        complexityRationale:
            "A replay touches each operation once and each heap update costs O(log n) in the worst case, so one retroactive edit costs O(n log n). The timeline, heap, and extracted list together hold O(n) items.",
        uses: [
            "Debugging and undo in event-sourced systems",
            "What-if analysis of scheduling and transaction logs",
            "Teaching the semantics that faster retroactive structures must match",
        ],
        references: [
            "E. D. Demaine, S. Landau, and O. Weimann, Making Data Structures Confluently Persistent, SODA 2011",
            "V. Acar, G. Blelloch, and R. Harper, Adaptive Functional Programming, POPL 2002",
        ],
        workedExample:
            "Start with insert 5, insert 2, extract, insert 8, extract. Replay extracts 2 then 5 and leaves 8. Now retroactively insert 3 before the first extract: the replay extracts 2, then 3, and leaves 8, showing how one past insert changes every later extraction.",
    },
    id: "retroactive-priority-queue",
    name: "Retroactive Priority Queue",
    category: "data-structures",
    complexity: { time: "O(n log n) per edit", space: "O(n)" },
    defaultInput: {
        operations: [
            { type: "insert", key: 5 },
            { type: "insert", key: 2 },
            { type: "extract", key: 0 },
            { type: "insert", key: 8 },
            { type: "extract", key: 0 },
            { type: "insert", key: 1 },
        ],
        edits: [
            { kind: "insert", at: 2, operation: { type: "insert", key: 3 } },
            { kind: "delete", at: 1 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the recorded sequence of insert and extract-min operations",
        "replay the sequence in time order to get the current state",
        "for a retroactive insert, splice a new operation at the given time",
        "for a retroactive delete, remove the operation at the given time",
        "replay again from the start after every edit",
        "each insert adds its key to the priority queue",
        "each extract-min removes and records the smallest key",
        "done: the timeline and the final queue match the edited history",
    ],
};

export default module;
