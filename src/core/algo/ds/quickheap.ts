/**
 * quickheap.ts – Quickheap (Incremental-Quicksort Priority Queue)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A quickheap is an array-based priority queue built on Incremental Quicksort.
 * The array is divided into chunks by a stack of pivot positions, with the
 * smallest pivot on top. Only the first chunk can hold the minimum, so
 * extract-min partitions that chunk until its minimum reaches the front, then
 * advances the head and pops the pivot. Inserts open a slot at the tail and
 * shift just enough pivots and elements to place the key in its chunk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert:      O(log n) expected amortized
 *   Extract-min: O(log n) expected amortized
 *   Space:       O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each array slot is a cell; extracted slots are dimmed on the left.
 *   - Pivot positions are PURPLE (pivot), the partition range is YELLOW.
 *   - Row 1 shows the pivot stack S with the smallest pivot on top.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Chunks are ordered: left chunk ≤ pivot ≤ right chunk.
 *   - The minimum always lies in the first chunk.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type QuickOp = { op: "insert"; value: number } | { op: "extractMin" };

interface QuickTask {
    ops?: QuickOp[];
}

const DEFAULT_OPS: QuickOp[] = [
    { op: "insert", value: 18 },
    { op: "insert", value: 29 },
    { op: "insert", value: 5 },
    { op: "insert", value: 51 },
    { op: "insert", value: 8 },
    { op: "extractMin" },
    { op: "insert", value: 4 },
    { op: "insert", value: 1 },
    { op: "extractMin" },
    { op: "insert", value: 16 },
    { op: "extractMin" },
    { op: "insert", value: 7 },
    { op: "extractMin" },
];

/**
 * The Quickheap generator.
 *
 * @param input `{ ops }` – insert and extract-min operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QuickTask | null) ?? {};
    const ops = task.ops ?? DEFAULT_OPS;
    const insertCount = ops.filter((operation) => operation.op === "insert").length;
    const capacity = insertCount + 2;

    const heap: Array<number | undefined> = new Array(capacity);
    const S: number[] = [0];
    let idx = 0;
    let step = 0;
    let seed = 0x2545f491;
    const extracted: number[] = [];
    const frames: VisualFrame[] = [];

    const rng = (): number => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 0x100000000;
    };

    const swap = (a: number, b: number): void => {
        const tmp = heap[a];
        heap[a] = heap[b];
        heap[b] = tmp;
    };

    const activeCount = (): number => {
        let count = 0;
        for (let pos = idx; pos < (S[0] ?? 0); pos += 1) {
            if (heap[pos] !== undefined) {
                count += 1;
            }
        }
        return count;
    };

    const record = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const end = S[0] ?? 0;
        const entities: VisualEntity[] = [];
        for (let pos = 0; pos < end; pos += 1) {
            const value = heap[pos];
            let state: EntityState = pos < idx ? "sorted" : "unvisited";
            if (pos >= idx && S.includes(pos)) {
                state = "pivot";
            }
            if (states.has(pos)) {
                state = states.get(pos) as EntityState;
            }
            entities.push({
                id: `cell-${pos}`,
                type: "cell",
                label: value === undefined ? "·" : String(value),
                value: value ?? -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: pos },
            });
        }
        S.forEach((position, depth) => {
            entities.push({
                id: `stack-${depth}`,
                type: "cell",
                label: `S${depth}=${position}`,
                value: position,
                state: "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: depth },
            });
        });
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "cell",
                label: "-",
                value: -1,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            });
        }
        frames.push({
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                idx,
                pivots: [...S],
                min: heap[idx] ?? null,
                size: activeCount(),
                extracted: [...extracted],
                ...extra,
            },
        });
        step += 1;
    };

    const insert = (value: number): void => {
        let pidx = 0;
        for (;;) {
            heap[(S[pidx] as number) + 1] = heap[S[pidx] as number];
            S[pidx] = (S[pidx] as number) + 1;
            if (S.length === pidx + 1 || ((heap[S[pidx + 1] as number] ?? Infinity) <= value)) {
                heap[(S[pidx] as number) - 1] = value;
                record(
                    `Insert ${value}: place it just left of pivot S${pidx}.`,
                    1,
                    new Map([[(S[pidx] as number) - 1, "sorted"]]),
                    { op: "insert" },
                );
                return;
            }
            record(
                `Insert ${value}: it is smaller than pivot ${heap[S[pidx + 1] as number] ?? "·"}, keep moving left.`,
                2,
                new Map([[S[pidx + 1] as number, "comparing"]]),
                { op: "insert" },
            );
            heap[(S[pidx] as number) - 1] = heap[(S[pidx + 1] as number) + 1];
            record(
                `Shift the chunk of S${pidx} one slot right to make room.`,
                3,
                new Map([[(S[pidx] as number) - 1, "active"]]),
                { op: "insert" },
            );
            pidx += 1;
        }
    };

    const iqs = (): void => {
        while (idx < (S[S.length - 1] as number)) {
            const top = S[S.length - 1] as number;
            const pick = idx + Math.floor(rng() * (top - idx));
            const pivot = heap[pick] as number;
            record(
                `Pick pivot ${pivot} at position ${pick} inside the first chunk.`,
                5,
                new Map([[pick, "comparing"]]),
                { op: "partition" },
            );
            swap(pick, top - 1);
            let store = idx;
            for (let pos = idx; pos < top - 1; pos += 1) {
                if ((heap[pos] as number) < pivot) {
                    swap(pos, store);
                    store += 1;
                }
            }
            swap(store, top - 1);
            S.push(store);
            record(
                `Partition around ${pivot}: it lands at ${store} and the pivot is pushed.`,
                6,
                new Map([[store, "pivot"]]),
                { op: "partition" },
            );
            record(
                `Recurse on the chunk left of ${store}; the minimum is inside it.`,
                7,
                new Map([[store, "pivot"]]),
                { op: "partition" },
            );
        }
    };

    const extract = (): number | null => {
        if (activeCount() === 0) {
            record("The quickheap is empty – nothing to extract.", 8, new Map(), {
                op: "extract",
            });
            return null;
        }
        record("Extract-min: run incremental quicksort on the first chunk.", 4, new Map(), {
            op: "extract",
        });
        iqs();
        const value = heap[idx] as number;
        record(
            `The minimum ${value} reached the head; advance idx and pop S.`,
            8,
            new Map([[idx, "sorted"]]),
            { op: "extract" },
        );
        idx += 1;
        S.pop();
        extracted.push(value);
        return value;
    };

    record("Quickheap – empty array, pivot stack S = {∞}.", 0);

    for (const operation of ops) {
        if (operation.op === "insert") {
            insert(operation.value);
        } else {
            extract();
        }
    }

    const remaining: number[] = [];
    for (let pos = idx; pos < (S[0] ?? 0); pos += 1) {
        const value = heap[pos];
        if (value !== undefined) {
            remaining.push(value);
        }
    }
    remaining.sort((a, b) => a - b);
    record(`Done – extracted [${extracted.join(", ")}], remaining [${remaining.join(", ")}].`, 9, new Map(), {
        op: "done",
        remaining,
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The Quickheap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A quickheap is quicksort used as a priority queue. A stack of pivot positions cuts the array into chunks that are ordered from left to right, and the minimum can only be in the first chunk. Extracting the minimum partitions that chunk until the minimum reaches the front, then slides the head forward. Inserting a key opens a slot at the tail and shifts pivots just enough to drop the key into the right chunk.",
        invariants: [
            "Pivot positions decrease from the bottom of the stack to the top.",
            "Every element in a chunk is ≤ its right pivot and ≥ its left pivot.",
            "The global minimum always sits in the first chunk.",
        ],
        correctness:
            "Partitioning a chunk around a pivot places smaller elements to its left and larger ones to its right, so the pivot separates two ordered chunks and the minimum stays on the left. Repeating until the left part is empty leaves the minimum at the head. Inserts restore the pivot invariant by shifting a single slot across the chunks, so the ordering that justifies extract-min is preserved.",
        complexityRationale:
            "Each partition is linear in the chunk it touches, and the expected depth of incremental quicksort is O(log n), giving expected O(log n) per extract-min. An insert shifts one slot per chunk crossed, also O(log n) expected. The array holds n elements, so space is O(n).",
        uses: [
            "Priority queues where simplicity and cache locality matter",
            "Dijkstra and best-first search on small to medium graphs",
            "Event queues with a mix of inserts and extract-mins",
        ],
        references: [
            "G. Navarro, R. Paredes, Quickheaps: Simple, Efficient, and Cache-Oblivious, Algorithmica, 2010",
            "G. Navarro, R. Paredes, On Sorting, Heaps, and Minimum Spanning Trees, Algorithmica, 2010",
        ],
        workedExample:
            "Insert 18, 29, 5, 51, 8 into an empty quickheap, then extract-min twice. The first extract partitions the single chunk until 5 reaches the front. The pivots left behind split the array, so inserting 1 afterwards shifts pivots instead of the whole array.",
    },
    id: "quickheap",
    name: "Quickheap",
    category: "data-structures",
    complexity: { time: "O(log n) expected per op", space: "O(n)" },
    defaultInput: { ops: DEFAULT_OPS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an array and a pivot stack S = {∞}",
        "insert x: shift the tail pivot right to open a slot",
        "  compare x with the next pivot to choose its chunk",
        "  shift the chunk right until x fits between two pivots",
        "extract-min: run incremental quicksort on the first chunk",
        "  pick a pivot inside the first chunk",
        "  partition the chunk around the pivot",
        "  push the pivot position and recurse on its left part",
        "extract-min: advance the head and pop the pivot",
        "done: the heap holds every element that was not extracted",
    ],
};

export default module;
