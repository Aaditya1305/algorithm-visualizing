/**
 * elimination-stack.ts – Elimination Stack
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An elimination stack combines a lock-free LIFO stack with a small array of
 * elimination slots. A push first parks its value in a free slot. A pop that
 * finds a parked push cancels the pair: the pop returns the pushed value and
 * neither operation touches the shared stack. Only when no slot matches does
 * an operation fall back to the shared top, committing the oldest parked push
 * first if the array is full.
 *
 * The slots are the concurrency trick. Two threads that meet in a slot finish
 * in constant time without contending on the same memory word. This demo runs
 * the operations one at a time but keeps the slot window explicit; the
 * observable pop sequence is exactly that of a plain LIFO stack.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   push / pop:  O(1) when a slot matches, O(1) otherwise
 *   Space:       O(n) for the stack plus O(W) slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 is the shared stack, bottom on the left.
 *   - Row 1 is the elimination array, W slots.
 *   - A parked push is YELLOW; a cancelled pair is GREEN; a commit is RED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At most W pushes are parked at once.
 *   - A pop returns the most recent parked push, else the shared top.
 *   - The pop sequence equals a plain LIFO stack's pop sequence.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type StackOp = { op: "push"; value: number } | { op: "pop" };

interface EliminationTask {
    window?: number;
    operations?: StackOp[];
}

interface Parked {
    value: number;
    age: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EliminationTask | null) ?? {};
    const window = Math.max(1, Math.min(task.window ?? 2, 4));
    const operations: StackOp[] = Array.isArray(task.operations)
        ? task.operations.slice(0, 30)
        : [
              { op: "push", value: 1 },
              { op: "push", value: 2 },
              { op: "push", value: 3 },
              { op: "pop" },
              { op: "pop" },
              { op: "pop" },
              { op: "push", value: 4 },
              { op: "pop" },
              { op: "pop" },
          ];

    const stack: number[] = [];
    const parked: Parked[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        stack.forEach((value, index) => {
            const id = `stack-${index}`;
            entities.push({
                id,
                type: "cell",
                label: String(value),
                value,
                state: states.get(id) ?? "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            });
        });
        for (let slot = 0; slot < window; slot += 1) {
            const entry = parked[slot];
            const id = `slot-${slot}`;
            entities.push({
                id,
                type: "cell",
                label: entry ? `${entry.value}·${entry.age}` : "-",
                value: entry?.value ?? 0,
                state: states.get(id) ?? (entry ? "comparing" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: slot, age: entry?.age ?? -1 },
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
                stack: [...stack],
                slots: parked.map((entry) => entry.value),
                window,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Elimination stack – empty shared stack and empty slots.", 0);

    for (const operation of operations) {
        for (const entry of parked) {
            entry.age += 1;
        }

        if (operation.op === "push") {
            const overflow = parked.length >= window;
            if (overflow) {
                yield emit(
                    `slot array is full – the oldest parked push must commit.`,
                    4,
                    new Map([["slot-0", "error"]]),
                );
                const oldest = parked.shift();
                if (oldest) {
                    stack.push(oldest.value);
                    yield emit(
                        `commit ${oldest.value} onto the shared stack.`,
                        5,
                        new Map([[`stack-${stack.length - 1}`, "sorted"]]),
                        { committed: oldest.value },
                    );
                }
            }
            parked.push({ value: operation.value, age: 0 });
            yield emit(
                `push ${operation.value}: park it in slot ${parked.length - 1}.`,
                1,
                new Map([[`slot-${parked.length - 1}`, "active"]]),
                { pushed: operation.value },
            );
            continue;
        }

        if (parked.length > 0) {
            const partner = parked.pop() as Parked;
            yield emit(
                `pop cancels parked push ${partner.value}: both complete without the stack.`,
                2,
                new Map([[`slot-${parked.length}`, "sorted"]]),
                { result: partner.value, eliminated: true },
            );
            yield emit(
                `the cancelled push never touches the shared stack.`,
                3,
                new Map(),
                { eliminated: true },
            );
        } else {
            const value = stack.pop();
            yield emit(
                value === undefined
                    ? "pop falls back to the shared stack, which is empty."
                    : `pop falls back to the shared stack top ${value}.`,
                6,
                new Map(value === undefined ? [] : [[`stack-${stack.length}`, "comparing"]]),
                { result: value ?? null, eliminated: false },
            );
        }
    }

    yield emit("Done – the pop sequence matches a plain LIFO stack.", 7, new Map(), {
        finalStack: [...stack, ...parked.map((entry) => entry.value)],
    });
}

/** The Elimination Stack module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An elimination stack lets a push and a pop finish by finding each other in a small slot array instead of both hammering the same top pointer. A push parks its value; a pop scans the slots and, on a match, returns that value and leaves the shared stack untouched. Only unmatched operations touch the shared top. The result behaves like a normal stack while spreading contention across several memory locations.",
        invariants: [
            "At most W pushes are parked at once.",
            "A parked push is either cancelled by one pop or committed to the stack.",
            "The pop sequence is the same as a plain LIFO stack's.",
        ],
        correctness:
            "Parked pushes are the most recent pushes that have not been popped, so cancelling the newest one on a pop returns exactly the value a sequential stack would return. If no push is parked, the shared top is the next most recent value, so the fallback pop is also correct. Committing the oldest parked push when the array is full preserves the order of values that were not cancelled. Every push is eventually either cancelled or committed, so no value is lost.",
        complexityRationale:
            "A push parks one value or commits one value, and a pop either cancels one slot or pops the shared top: O(1) per operation. The stack holds at most n values and the slot array holds W, so the space is O(n + W).",
        uses: [
            "Lock-free stacks under high contention",
            "Work-stealing runtimes that need cheap cancellation",
            "Concurrent pools where push/pop pairs can shortcut",
        ],
        references: [
            "D. Hendler, N. Shavit, L. Yerushalmi, A Scalable Lock-Free Stack Algorithm, SPAA 2004",
            "M. Herlihy and N. Shavit, The Art of Multiprocessor Programming, Chapter 11",
        ],
        workedExample:
            "Window 2. Push 1 and 2 park in slots 0 and 1. Push 3 finds the array full, so 1 commits to the stack and 3 takes its slot. A pop cancels 3, the next cancels 2, and the next pops the committed 1. The sequence 3, 2, 1 is exactly what a plain stack returns.",
    },
    id: "elimination-stack",
    name: "Elimination Stack",
    category: "data-structures",
    complexity: { time: "O(1) push/pop", space: "O(n + W)" },
    defaultInput: {
        window: 2,
        operations: [
            { op: "push", value: 1 },
            { op: "push", value: 2 },
            { op: "push", value: 3 },
            { op: "pop" },
            { op: "pop" },
            { op: "pop" },
            { op: "push", value: 4 },
            { op: "pop" },
            { op: "pop" },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty shared stack and W elimination slots",
        "push v: place v in a free elimination slot",
        "pop: if a slot holds a push, cancel the pair and return that value",
        "a cancelled push never touches the shared stack",
        "push v: if no slot is free, commit the oldest slot to the stack",
        "commit: push the slot value onto the shared stack",
        "pop: with no slot to cancel, pop the shared stack",
        "done: the pop sequence matches a plain LIFO stack",
    ],
};

export default module;
