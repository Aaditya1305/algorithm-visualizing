/**
 * software-transactional-memory.ts - TL2-Style Optimistic STM
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A software transactional memory lets a thread group reads and writes into a
 * transaction that either commits atomically or aborts and retries, without
 * holding a lock for its whole duration. This module follows the TL2 design:
 * every shared cell carries a version number, a transaction records the
 * versions it read at its start snapshot, and at commit it locks only the
 * cells it wrote, revalidates the read set, and publishes the writes under one
 * new global version. A conflicting transaction aborts instead of blocking.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(events * write-set size) to replay a schedule
 *   Space: O(cells + read set + write set) per active transaction
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per shared cell: value, version, lock owner.
 *   - The summary row shows the global version and the commit and abort counts.
 *   - The cell touched by the current event is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type StmOp = "begin" | "read" | "write" | "commit";

export interface StmEvent {
    txn: number;
    op: StmOp;
    cell?: number;
    value?: number;
}

export interface StmCell {
    value: number;
    version: number;
    lock: number | null;
}

export interface StmStep {
    line: number;
    phase: string;
    description: string;
    memory: StmCell[];
    globalVersion: number;
    txn: number;
    attempt: number;
    status: string;
    committed: number;
    aborted: number;
    focus: number;
}

export interface StmCommit {
    txn: number;
    attempt: number;
    writes: Array<[number, number]>;
    reads: Array<{ cell: number; value: number; ownWrite: boolean }>;
    readOnly: boolean;
}

interface TxnState {
    active: boolean;
    startVersion: number;
    reads: Map<number, number>;
    observed: Map<number, number>;
    ownWriteReads: Set<number>;
    writes: Map<number, number>;
}

const freshTxn = (startVersion: number): TxnState => ({
    active: true,
    startVersion,
    reads: new Map(),
    observed: new Map(),
    ownWriteReads: new Set(),
    writes: new Map(),
});

/**
 * Replay a fixed transaction schedule. The returned steps are exactly the
 * frames (minus layout), and the commit log is the serializability oracle.
 */
export function replayStm(
    initial: number[],
    events: StmEvent[],
): { steps: StmStep[]; commits: StmCommit[] } {
    const memory: StmCell[] = initial.map((value) => ({ value, version: 0, lock: null }));
    const txns: TxnState[] = [];
    const attempts: number[] = [];
    let globalVersion = 0;
    let committed = 0;
    let aborted = 0;
    const steps: StmStep[] = [];
    const commits: StmCommit[] = [];

    const snapshot = (): StmCell[] => memory.map((cell) => ({ ...cell }));
    const push = (
        line: number,
        phase: string,
        description: string,
        txn: number,
        status: string,
        focus: number,
    ): void => {
        steps.push({
            line,
            phase,
            description,
            memory: snapshot(),
            globalVersion,
            txn,
            attempt: attempts[txn] ?? 1,
            status,
            committed,
            aborted,
            focus,
        });
    };

    for (const event of events) {
        const txn = Math.max(0, Math.trunc(event.txn));
        const cell = Math.trunc(event.cell ?? 0);
        let state = txns[txn];

        if (event.op === "begin") {
            attempts[txn] = (attempts[txn] ?? 0) + 1;
            txns[txn] = freshTxn(globalVersion);
            push(
                1,
                "begin",
                `Transaction ${txn} begins at global version ${globalVersion} (attempt ${attempts[txn]}).`,
                txn,
                "active",
                -1,
            );
            continue;
        }

        if (!state || !state.active) {
            push(
                2,
                "skip",
                `Transaction ${txn} is not active, so event ${event.op} is ignored.`,
                txn,
                "inactive",
                -1,
            );
            continue;
        }

        if (event.op === "read") {
            if (state.writes.has(cell)) {
                const buffered = state.writes.get(cell) ?? 0;
                state.ownWriteReads.add(cell);
                push(
                    2,
                    "read-own",
                    `Transaction ${txn} reads cell ${cell} from its own write set (${buffered}).`,
                    txn,
                    "active",
                    cell,
                );
            } else if (memory[cell]?.lock !== null && memory[cell]?.lock !== txn) {
                push(
                    3,
                    "read-abort",
                    `Transaction ${txn} aborts: cell ${cell} is locked by transaction ${memory[cell]?.lock}.`,
                    txn,
                    "aborted",
                    cell,
                );
                state.active = false;
                aborted += 1;
            } else if ((memory[cell]?.version ?? 0) > state.startVersion) {
                push(
                    3,
                    "read-abort",
                    `Transaction ${txn} aborts: cell ${cell} has version ${memory[cell]?.version} newer than its snapshot ${state.startVersion}.`,
                    txn,
                    "aborted",
                    cell,
                );
                state.active = false;
                aborted += 1;
            } else if (state.reads.has(cell) && state.reads.get(cell) !== memory[cell]?.version) {
                push(
                    3,
                    "read-abort",
                    `Transaction ${txn} aborts: cell ${cell} changed between two reads.`,
                    txn,
                    "aborted",
                    cell,
                );
                state.active = false;
                aborted += 1;
            } else {
                state.reads.set(cell, memory[cell]?.version ?? 0);
                state.observed.set(cell, memory[cell]?.value ?? 0);
                push(
                    2,
                    "read",
                    `Transaction ${txn} reads cell ${cell} = ${memory[cell]?.value} at version ${memory[cell]?.version}.`,
                    txn,
                    "active",
                    cell,
                );
            }
            continue;
        }

        if (event.op === "write") {
            const value = Math.trunc(event.value ?? 0);
            state.writes.set(cell, value);
            push(
                4,
                "write",
                `Transaction ${txn} buffers a write of cell ${cell} = ${value}.`,
                txn,
                "active",
                cell,
            );
            continue;
        }

        const writeCells = [...state.writes.keys()].sort((a, b) => a - b);
        let conflict = false;
        for (const target of writeCells) {
            const slot = memory[target];
            if (!slot) continue;
            if (slot.lock !== null && slot.lock !== txn) conflict = true;
            else slot.lock = txn;
        }
        push(
            5,
            "lock",
            writeCells.length > 0
                ? `Transaction ${txn} locks cell(s) ${writeCells.join(", ")} for commit.`
                : `Transaction ${txn} has an empty write set, so there is nothing to lock.`,
            txn,
            "committing",
            writeCells[0] ?? -1,
        );

        const invalid = [...state.reads.entries()].find(([target, version]) => {
            const slot = memory[target];
            return !slot || slot.version !== version || (slot.lock !== null && slot.lock !== txn);
        });

        if (conflict || invalid) {
            for (const target of writeCells) {
                const slot = memory[target];
                if (slot && slot.lock === txn) slot.lock = null;
            }
            state.active = false;
            aborted += 1;
            push(
                8,
                "commit-abort",
                conflict
                    ? `Transaction ${txn} aborts: a write-set cell is locked by another transaction.`
                    : `Transaction ${txn} aborts: cell ${invalid?.[0]} moved from version ${invalid?.[1]} to ${memory[invalid?.[0] ?? 0]?.version}.`,
                txn,
                "aborted",
                invalid?.[0] ?? writeCells[0] ?? -1,
            );
            continue;
        }

        push(
            6,
            "validate",
            `Transaction ${txn} validates its read set against the locked memory.`,
            txn,
            "validated",
            -1,
        );

        const readOnly = writeCells.length === 0;
        if (!readOnly) {
            const nextVersion = globalVersion + 1;
            for (const target of writeCells) {
                const slot = memory[target];
                if (!slot) continue;
                slot.value = state.writes.get(target) ?? 0;
                slot.version = nextVersion;
                slot.lock = null;
            }
            globalVersion = nextVersion;
        }
        committed += 1;
        commits.push({
            txn,
            attempt: attempts[txn] ?? 1,
            writes: writeCells.map((target) => [target, state.writes.get(target) ?? 0]),
            reads: [...state.reads.keys()].map((target) => ({
                cell: target,
                value: state.observed.get(target) ?? 0,
                ownWrite: state.ownWriteReads.has(target),
            })),
            readOnly,
        });
        state.active = false;
        push(
            7,
            readOnly ? "commit-read-only" : "commit",
            readOnly
                ? `Transaction ${txn} commits read-only; the global version stays at ${globalVersion}.`
                : `Transaction ${txn} publishes its writes at version ${globalVersion} and releases its locks.`,
            txn,
            "committed",
            writeCells[0] ?? -1,
        );
    }

    return { steps, commits };
}

function makeCells(
    step: StmStep | null,
    cells: number,
    globalVersion: number,
    committed: number,
    aborted: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < cells; row += 1) {
        const cell = step?.memory[row] ?? { value: 0, version: 0, lock: null };
        const values: Array<string | number> = [
            cell.value,
            cell.version,
            cell.lock === null ? "-" : `T${cell.lock}`,
            "cell",
        ];
        for (let col = 0; col < 4; col += 1) {
            const state: EntityState =
                row === step?.focus
                    ? step.status === "committed"
                        ? "sorted"
                        : "comparing"
                    : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(values[col] ?? ""),
                value: values[col] ?? "",
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    role: ["value", "version", "lock", "kind"][col] ?? "value",
                    cell: row,
                },
            });
        }
    }
    const summary: Array<string | number> = [globalVersion, committed, aborted, "clock"];
    for (let col = 0; col < 4; col += 1) {
        entities.push({
            id: `cell-${cells}-${col}`,
            type: "cell",
            label: String(summary[col] ?? ""),
            value: summary[col] ?? "",
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                row: cells,
                col,
                role: ["global-version", "committed", "aborted", "summary"][col] ?? "value",
            },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cells?: number[]; events?: StmEvent[] } | null) ?? {};
    const initial =
        Array.isArray(task.cells) && task.cells.length > 0
            ? task.cells.map((value) => Math.trunc(value))
            : [100, 100];
    const events: StmEvent[] =
        Array.isArray(task.events) && task.events.length > 0
            ? task.events.map((event) => ({
                  txn: Math.trunc(event.txn),
                  op: event.op,
                  cell: event.cell,
                  value: event.value,
              }))
            : [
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
    const { steps } = replayStm(initial, events);

    let stepNumber = 0;
    const push = (
        line: number,
        description: string,
        frameStep: StmStep | null,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber,
            entities: makeCells(
                frameStep,
                initial.length,
                frameStep?.globalVersion ?? 0,
                frameStep?.committed ?? 0,
                frameStep?.aborted ?? 0,
            ),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: initial.length + 1,
                cols: 4,
                cells: initial.map((_, index) => index),
                ...meta,
            },
        };
        stepNumber += 1;
        return frame;
    };

    yield push(
        0,
        `Shared memory has ${initial.length} cell(s) at version zero; replay the transaction schedule.`,
        null,
        {
            phase: "init",
            txn: -1,
            status: "init",
            globalVersion: 0,
            committed: 0,
            aborted: 0,
        },
    );

    for (const step of steps) {
        yield push(step.line, step.description, step, {
            phase: step.phase,
            txn: step.txn,
            attempt: step.attempt,
            status: step.status,
            globalVersion: step.globalVersion,
            committed: step.committed,
            aborted: step.aborted,
            focus: step.focus,
        });
    }

    const final = steps[steps.length - 1];
    yield push(
        9,
        `Done: global version ${final?.globalVersion ?? 0}, ${final?.committed ?? 0} commit(s), ${final?.aborted ?? 0} abort(s).`,
        final ?? null,
        {
            phase: "done",
            txn: -1,
            status: "done",
            globalVersion: final?.globalVersion ?? 0,
            committed: final?.committed ?? 0,
            aborted: final?.aborted ?? 0,
            values: final?.memory.map((cell) => cell.value) ?? initial,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Optimistic concurrency bets that conflicts are rare. A transaction runs without locks, noting the version of every cell it reads and buffering every write. Only at commit does it take locks on the cells it will change, check that nothing it read moved, and then publish all writes at once. If the check fails, the transaction throws its work away and retries, so no thread ever waits on a lock while doing useful computation.",
        invariants: [
            "A cell's version increases by exactly one per publishing commit.",
            "A transaction's read set records a version no newer than its start snapshot.",
            "Locks are held only during the commit critical section.",
            "An aborted transaction applies no writes and releases every lock it took.",
        ],
        correctness:
            "Consider the order in which transactions commit. When a transaction commits, every cell it read still has the version it observed, so no earlier commit changed those cells after the read. Its writes are published at a single new global version while its write locks block concurrent publishers. Hence each committed transaction can be placed at its commit point in a serial history, and read-only transactions validate the same read set without publishing anything. Aborted transactions have no effect, so the final memory equals a serial execution of the committed transactions.",
        complexityRationale:
            "Each event touches a constant number of cells, while the commit validates and locks the read and write sets, which are bounded by the number of cells touched by that transaction. Over e events this is O(e * set size) time, and each active transaction stores at most one entry per touched cell, O(cells) space.",
        uses: [
            "Concurrent data structures in managed runtimes",
            "Database kernels experimenting with optimistic concurrency",
            "Teaching conflict detection and serializability",
        ],
        references: [
            "Dice, Shalev, and Shavit, Transactional Locking II, DISC 2006",
            "Herlihy and Moss, Transactional Memory: Architectural Support for Lock-Free Data Structures, ISCA 1993",
            "Guerraoui and Kapalka, Principles of Transactional Memory, Morgan and Claypool 2010",
        ],
        workedExample:
            "T0 reads A at version 0. T1 reads A, writes it, and commits at version 1. When T0 tries to commit it locks A, revalidates its read of version 0 against the current version 1, and aborts. T0 retries, reads the new A, writes it, and commits at version 2. The final value is T0's, and the history is equivalent to running T1 then T0.",
    },
    id: "software-transactional-memory",
    name: "Software Transactional Memory",
    category: "parallel-distributed",
    complexity: { time: "O(events * set size)", space: "O(cells)" },
    defaultInput: {
        cells: [100, 100],
        events: [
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
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the shared cells and the transaction schedule",
        "begin a transaction and remember the global version",
        "on read, record the cell version and check it is not locked",
        "abort if a cell was changed after the transaction started",
        "on write, buffer the new value in the write set",
        "at commit, lock every cell in the write set",
        "validate that no recorded read version changed",
        "apply the buffered writes at one new version and unlock",
        "otherwise release the locks and abort the transaction",
        "done: report the global version, commits, and aborts",
    ],
};

export default module;
