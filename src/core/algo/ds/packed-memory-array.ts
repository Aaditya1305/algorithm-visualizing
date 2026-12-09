/**
 * packed-memory-array.ts – Packed Memory Array
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A packed memory array (PMA) is a sorted array with gaps. Elements live in
 * sorted order but are spread out so an insertion only shifts a short run into
 * the nearest empty slot. The array is a power of two, and every aligned
 * segment keeps its density inside a window (roughly 1/4 to 3/4). When a
 * segment gets too full, a larger enclosing segment is redistributed evenly;
 * when the root is too full the array doubles. Searching binary searches the
 * logical ranks, using a Fenwick tree over occupancy to jump from a rank to a
 * physical slot.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Search:  O(log n)
 *   Insert:  O(log^2 n) amortized (O(n) on a full rebuild)
 *   Delete:  O(log^2 n) amortized
 *   Space:   O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every physical slot is a cell: a key, or · when empty.
 *   - Shifted cells are YELLOW; a redistributed segment is PURPLE;
 *     a freshly inserted key is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Occupied slots are sorted by key with no duplicates.
 *   - Every large segment keeps its density within [1/4, 3/4] after rebalancing.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type PmaOp = { op: "insert"; key: number } | { op: "delete"; key: number } | { op: "search"; key: number };

interface PmaTask {
    ops?: PmaOp[];
}

const DEFAULT_OPS: PmaOp[] = [
    { op: "insert", key: 5 },
    { op: "insert", key: 2 },
    { op: "insert", key: 8 },
    { op: "insert", key: 1 },
    { op: "insert", key: 9 },
    { op: "insert", key: 3 },
    { op: "insert", key: 7 },
    { op: "insert", key: 4 },
    { op: "insert", key: 6 },
    { op: "insert", key: 10 },
    { op: "delete", key: 1 },
    { op: "delete", key: 9 },
    { op: "delete", key: 4 },
    { op: "delete", key: 7 },
    { op: "search", key: 5 },
    { op: "search", key: 99 },
    { op: "insert", key: 11 },
    { op: "insert", key: 12 },
    { op: "insert", key: 13 },
    { op: "delete", key: 2 },
    { op: "delete", key: 3 },
    { op: "search", key: 6 },
];

class Fenwick {
    tree: number[];
    n: number;

    constructor(n: number) {
        this.n = n;
        this.tree = new Array<number>(n + 1).fill(0);
    }

    add(index: number, delta: number): void {
        for (let i = index + 1; i <= this.n; i += i & -i) {
            this.tree[i] = (this.tree[i] ?? 0) + delta;
        }
    }

    prefix(index: number): number {
        let sum = 0;
        for (let i = index; i > 0; i -= i & -i) {
            sum += this.tree[i] ?? 0;
        }
        return sum;
    }

    /** Physical index of the k-th occupied slot (0-based). */
    select(k: number): number {
        let index = 0;
        let bit = 1;
        while (bit << 1 <= this.n) {
            bit <<= 1;
        }
        for (; bit > 0; bit >>= 1) {
            const next = index + bit;
            if (next <= this.n && (this.tree[next] ?? 0) <= k) {
                index = next;
                k -= this.tree[next] ?? 0;
            }
        }
        return index;
    }
}

function upperBound(size: number): number {
    return size <= 4 ? size : Math.floor((size * 3) / 4);
}

function lowerBound(size: number): number {
    return size <= 4 ? 0 : Math.ceil(size / 4);
}

/**
 * The Packed Memory Array generator.
 *
 * @param input `{ ops }` – insert, delete and search operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PmaTask | null) ?? {};
    const ops = task.ops ?? DEFAULT_OPS;

    let capacity = 8;
    let slots: Array<number | null> = new Array<number | null>(capacity).fill(null);
    let fenwick = new Fenwick(capacity);
    let step = 0;
    const frames: VisualFrame[] = [];

    const keys = (): number[] => slots.filter((slot): slot is number => slot !== null);
    const count = (): number => fenwick.prefix(capacity);

    const rebuild = (): void => {
        fenwick = new Fenwick(capacity);
        slots.forEach((slot, index) => {
            if (slot !== null) {
                fenwick.add(index, 1);
            }
        });
    };

    const segmentCount = (start: number, size: number): number =>
        fenwick.prefix(start + size) - fenwick.prefix(start);

    const record = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const entities: VisualEntity[] = slots.map((slot, index) => ({
            id: `slot-${index}`,
            type: "cell",
            label: slot === null ? "·" : String(slot),
            value: slot ?? -1,
            state: states.get(index) ?? (slot === null ? "idle" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        }));
        frames.push({
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                capacity,
                count: count(),
                keys: keys(),
                ...extra,
            },
        });
        step += 1;
    };

    const redistribute = (start: number, size: number, reason: "overflow" | "underflow"): void => {
        const segmentKeys: number[] = [];
        for (let index = start; index < start + size; index += 1) {
            const slot = slots[index];
            if (slot !== null) {
                segmentKeys.push(slot);
            }
        }
        for (let index = start; index < start + size; index += 1) {
            slots[index] = null;
        }
        segmentKeys.forEach((key, position) => {
            const target = start + Math.floor(((position + 1) * size) / (segmentKeys.length + 1));
            slots[target] = key;
        });
        rebuild();
        const states = new Map<number, EntityState>();
        for (let index = start; index < start + size; index += 1) {
            states.set(index, reason === "overflow" ? "highlight" : "pivot");
        }
        record(
            `Redistribute ${segmentKeys.length} keys evenly over [${start}, ${start + size}).`,
            reason === "overflow" ? 3 : 6,
            states,
            { op: "rebalance", reason },
        );
    };

    const doubleCapacity = (): void => {
        const all = keys();
        const nextCapacity = capacity * 2;
        const nextSlots: Array<number | null> = new Array<number | null>(nextCapacity).fill(null);
        all.forEach((key, position) => {
            nextSlots[Math.floor(((position + 1) * nextCapacity) / (all.length + 1))] = key;
        });
        capacity = nextCapacity;
        slots = nextSlots;
        rebuild();
        record(`Root too dense – double capacity to ${capacity} and redistribute.`, 4, new Map(), {
            op: "grow",
        });
    };

    const rebalanceAfterInsert = (placed: number): void => {
        for (let size = 4; size <= capacity; size *= 2) {
            const start = placed & ~(size - 1);
            if (segmentCount(start, size) <= upperBound(size)) {
                continue;
            }
            let handled = false;
            for (let level = size * 2; level <= capacity; level *= 2) {
                const biggerStart = placed & ~(level - 1);
                if (segmentCount(biggerStart, level) <= upperBound(level)) {
                    redistribute(biggerStart, level, "overflow");
                    handled = true;
                    break;
                }
            }
            if (!handled) {
                doubleCapacity();
            }
            return;
        }
    };

    const rebalanceAfterDelete = (removed: number): void => {
        for (let size = 4; size <= capacity; size *= 2) {
            const start = removed & ~(size - 1);
            if (segmentCount(start, size) >= lowerBound(size)) {
                continue;
            }
            for (let level = size * 2; level <= capacity; level *= 2) {
                const biggerStart = removed & ~(level - 1);
                const density = segmentCount(biggerStart, level);
                if (density >= lowerBound(level) && density <= upperBound(level)) {
                    redistribute(biggerStart, level, "underflow");
                    break;
                }
            }
            return;
        }
    };

    const rankOf = (key: number): number => {
        let lo = 0;
        let hi = count();
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            const physical = fenwick.select(mid);
            if ((slots[physical] as number) < key) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    };

    const findKey = (key: number): number => {
        let lo = 0;
        let hi = count() - 1;
        while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const physical = fenwick.select(mid);
            const value = slots[physical];
            if (value === key) {
                return physical;
            }
            if ((value as number) < key) {
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return -1;
    };

    const insert = (key: number): void => {
        if (findKey(key) >= 0) {
            record(`Insert ${key}: already present.`, 1, new Map(), { op: "insert", key });
            return;
        }
        let placed = -1;
        for (;;) {
            const rank = rankOf(key);
            const position = rank >= count()
                ? (count() === 0 ? 0 : fenwick.select(count() - 1) + 1)
                : fenwick.select(rank);
            record(`Binary search places ${key} at rank ${rank} (slot ${position}).`, 1, new Map(), {
                op: "insert",
                key,
            });

            if (position < capacity && slots[position] === null) {
                slots[position] = key;
                fenwick.add(position, 1);
                placed = position;
            } else {
                let right = -1;
                for (let index = Math.min(position, capacity - 1); index < capacity; index += 1) {
                    if (slots[index] === null) {
                        right = index;
                        break;
                    }
                }
                let left = -1;
                for (let index = Math.min(position, capacity - 1); index >= 0; index -= 1) {
                    if (slots[index] === null) {
                        left = index;
                        break;
                    }
                }
                if (right < 0 && left < 0) {
                    doubleCapacity();
                    continue;
                }
                const rightDistance = right >= 0 ? right - position : Infinity;
                const leftDistance = left >= 0 ? position - left : Infinity;
                if (rightDistance <= leftDistance) {
                    for (let index = right; index > position; index -= 1) {
                        slots[index] = slots[index - 1] ?? null;
                    }
                    slots[position] = key;
                    fenwick.add(right, 1);
                    placed = position;
                } else {
                    const target = position - 1;
                    for (let index = left; index < target; index += 1) {
                        slots[index] = slots[index + 1] ?? null;
                    }
                    slots[target] = key;
                    fenwick.add(left, 1);
                    placed = target;
                }
            }
            record(`Shift the nearest run and write ${key} into slot ${placed}.`, 2, new Map([[placed, "sorted"]]), {
                op: "insert",
                key,
            });
            break;
        }
        if (placed >= 0) {
            rebalanceAfterInsert(placed);
        }
    };

    const remove = (key: number): void => {
        const position = findKey(key);
        if (position < 0) {
            record(`Delete ${key}: absent.`, 5, new Map(), { op: "delete", key, found: false });
            return;
        }
        slots[position] = null;
        fenwick.add(position, -1);
        record(`Delete ${key}: slot ${position} is now empty.`, 5, new Map([[position, "error"]]), {
            op: "delete",
            key,
            found: true,
        });
        rebalanceAfterDelete(position);
    };

    const search = (key: number): void => {
        const position = findKey(key);
        record(
            `Search ${key}: ${position >= 0 ? `found in slot ${position}` : "absent"}.`,
            7,
            position >= 0 ? new Map([[position, "sorted"]]) : new Map(),
            { op: "search", key, found: position >= 0 },
        );
    };

    record("Packed memory array – eight empty slots.", 0);

    for (const operation of ops) {
        if (operation.op === "insert") {
            insert(operation.key);
        } else if (operation.op === "delete") {
            remove(operation.key);
        } else {
            search(operation.key);
        }
        const last = frames[frames.length - 1];
        if (last) {
            last.meta.result = true;
        }
    }

    record(`Done – sorted keys [${keys().join(", ")}] with capacity ${capacity}.`, 8, new Map(), {
        op: "done",
        result: true,
    });

    for (const frame of frames) {
        yield frame;
    }
}

/** The Packed Memory Array module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sorted array is great to search and terrible to insert into. A packed memory array keeps the order but leaves gaps, so an insertion shifts only a short run into the nearest hole. Segments are kept within a density window; when one gets too full, a larger segment is spread out evenly, and when the whole array is too full it doubles.",
        invariants: [
            "Occupied slots are sorted by key and contain no duplicates.",
            "After rebalancing, every large segment has density between 1/4 and 3/4.",
            "The Fenwick tree counts exactly the occupied slots.",
        ],
        correctness:
            "Binary search over ranks locates the insertion point because the occupied slots are sorted. Shifting a contiguous run preserves their order and opens one hole at the insertion point, so the new key lands between its neighbors. Redistribution rewrites a segment with the same keys in the same order, only with different gaps, so it cannot change the logical sequence. Doubling does the same over the whole array. Deletion removes a key and rebalancing only changes gaps. Therefore searches always agree with a sorted array of the inserted keys.",
        complexityRationale:
            "A rank-to-slot jump is O(log n) with the Fenwick tree, and binary search does O(log n) of them, so search is O(log n). An insertion shifts at most one segment's worth of slots and a redistribution costs O(segment size); the density window makes these costs amortized O(log n) per level, O(log^2 n) overall. Space is one slot per element plus constant occupancy metadata, O(n).",
        uses: [
            "Cache-oblivious ordered dictionaries",
            "In-memory indexes and search structures",
            "Maintaining sorted data under a stream of insertions and deletions",
            "Database indexes that favor locality over strict worst-case bounds",
        ],
        references: [
            "M. A. Bender, E. D. Demaine, M. Farach-Colton, Cache-Oblivious B-Trees, FOCS 2000",
            "A. Itai, A. G. Konheim, M. Rodeh, A Sparse Table Implementation of Priority Queues, ICALP 1981",
            "M. A. Bender, H. Hu, An Adaptive Packed-Memory Array, SIGMOD 2006",
        ],
        workedExample:
            "Insert 5, 2, 8, 1, 9, 3, 7, 4, 6, 10 into capacity 8. The first keys spread out; once a segment passes 3/4 density it is redistributed, and when the root is full the array doubles to 16. Deleting a cluster of keys then thins a segment below 1/4, so a larger segment is redistributed to restore the density window.",
    },
    id: "packed-memory-array",
    name: "Packed Memory Array",
    category: "data-structures",
    complexity: { time: "O(log^2 n) amortized update", space: "O(n)" },
    defaultInput: { ops: DEFAULT_OPS },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty array of power-of-two capacity",
        "insert x: binary search the occupied slots for x's rank",
        "  shift the nearest run of elements to open a gap at x's position",
        "  if a segment is too dense, redistribute it evenly",
        "  if the root is too dense, double the capacity and redistribute",
        "delete x: remove it and check the enclosing segments for underflow",
        "  rebalance an underfull segment from a larger one",
        "search x: binary search ranks, mapping each rank to a physical slot",
        "done: slots stay sorted with bounded density per segment",
    ],
};

export default module;
