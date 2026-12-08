/**
 * order-maintenance-list.ts – Order-Maintenance List
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An order-maintenance structure keeps a dynamic list of items and answers
 * "does a come before b?" in constant time while supporting insert and delete
 * anywhere in the list. The trick is to give every item a numeric label that
 * increases with list order: comparison is just a label comparison. Labels are
 * spaced far apart, and when a gap runs out a nearby window of items is
 * relabeled evenly, so insertions stay cheap amortized.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Order compare: O(1)
 *   Insert / delete: O(1) amortized (O(n) worst case on relabel)
 *   Space:          O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each item is a cell labelled `key:label`, left to right in list order.
 *   - The item just inserted or compared is GREEN (sorted).
 *   - A relabeled window is YELLOW (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Labels are strictly increasing along the list.
 *   - Comparing labels gives the same answer as comparing list positions.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type OrderOp =
    | { op: "insertAfter"; after: number; key: number }
    | { op: "delete"; key: number }
    | { op: "compare"; a: number; b: number };

interface OrderTask {
    ops?: OrderOp[];
}

interface Item {
    key: number;
    label: number;
}

const GAP = 4;
const WINDOW = 2;

const DEFAULT_OPS: OrderOp[] = [
    { op: "insertAfter", after: -1, key: 50 },
    { op: "insertAfter", after: 50, key: 60 },
    { op: "insertAfter", after: 60, key: 70 },
    { op: "insertAfter", after: 70, key: 80 },
    { op: "insertAfter", after: 70, key: 71 },
    { op: "insertAfter", after: 70, key: 72 },
    { op: "insertAfter", after: 70, key: 73 },
    { op: "insertAfter", after: 70, key: 74 },
    { op: "insertAfter", after: 70, key: 75 },
    { op: "compare", a: 71, b: 80 },
    { op: "delete", key: 72 },
    { op: "compare", a: 50, b: 75 },
    { op: "insertAfter", after: 60, key: 65 },
    { op: "compare", a: 65, b: 70 },
];

function sign(value: number): number {
    return value < 0 ? -1 : value > 0 ? 1 : 0;
}

/**
 * The Order-Maintenance List generator.
 *
 * @param input `{ ops }` – insert-after, delete and compare operations.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as OrderTask | null) ?? {};
    const ops = task.ops ?? DEFAULT_OPS;

    let items: Item[] = [];
    let step = 0;
    const frames: VisualFrame[] = [];

    const indexOf = (key: number): number => items.findIndex((item) => item.key === key);

    const record = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const entities: VisualEntity[] = items.map((item, index) => ({
            id: `item-${item.key}`,
            type: "cell",
            label: `${item.key}:${item.label}`,
            value: item.label,
            state: states.get(index) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, key: item.key },
        }));
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "cell",
                label: "-",
                value: 0,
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
                order: items.map((item) => item.key),
                labels: items.map((item) => item.label),
                ...extra,
            },
        });
        step += 1;
    };

    /** Relabel a window around `target` so there is room for one more item. */
    const relabelAround = (next: Item[], target: number): void => {
        let size = WINDOW;
        let grewTo = 0;
        let whole = false;
        let finalLo = 0;
        let finalHi = next.length;
        for (;;) {
            const n = next.length;
            let lo = Math.max(0, target - Math.floor(size / 2));
            let hi = Math.min(n, lo + size);
            lo = Math.max(0, hi - size);
            const left = lo > 0 ? (next[lo - 1] as Item).label
                : ((next[hi]?.label ?? GAP) - (hi + 1) * GAP);
            const right = hi < n ? (next[hi] as Item).label
                : ((next[lo - 1]?.label ?? 0) + (n - lo + 1) * GAP);
            const span = right - left;
            if (span > hi - lo) {
                const count = hi - lo;
                for (let offset = 0; offset < count; offset += 1) {
                    (next[lo + offset] as Item).label =
                        left + Math.round(((offset + 1) * span) / (count + 1));
                }
                finalLo = lo;
                finalHi = hi;
                break;
            }
            if (size >= n) {
                for (let pos = 0; pos < n; pos += 1) {
                    (next[pos] as Item).label = (pos + 1) * GAP;
                }
                whole = true;
                finalLo = 0;
                finalHi = n;
                break;
            }
            size = Math.min(n, size * 2);
            grewTo = size;
        }
        items = next;
        const states = new Map<number, EntityState>();
        for (let pos = finalLo; pos < finalHi; pos += 1) {
            states.set(pos, "highlight");
        }
        record(
            `Relabel the window [${finalLo}, ${finalHi}) evenly between its boundaries.`,
            3,
            states,
            { op: "insert" },
        );
        if (whole) {
            record("The window is still too dense – relabel the whole list.", 4, states, {
                op: "insert",
            });
        } else if (grewTo > 0) {
            record(`The window had to grow to ${grewTo} items to find room.`, 4, states, {
                op: "insert",
            });
        }
    };

    record("Order-maintenance list – labels are spaced far apart.", 0);

    for (const operation of ops) {
        if (operation.op === "insertAfter") {
            const target = operation.after === -1 ? 0 : indexOf(operation.after) + 1;
            const next = [...items];
            const item: Item = { key: operation.key, label: 0 };
            next.splice(target, 0, item);
            const left = target > 0 ? (next[target - 1] as Item).label : ((next[target + 1]?.label ?? GAP) - GAP);
            const right = target + 1 < next.length ? (next[target + 1] as Item).label : left + GAP;
            if (right - left > 1) {
                item.label = left + Math.floor((right - left) / 2);
                items = next;
                record(
                    `Insert ${item.key} after ${operation.after}: gap (${left}, ${right}) allows label ${item.label}.`,
                    2,
                    new Map([[target, "sorted"]]),
                    { op: "insert", result: true },
                );
            } else {
                record(
                    `Insert ${item.key}: no gap between ${left} and ${right}.`,
                    1,
                    new Map(),
                    { op: "insert" },
                );
                items = next;
                relabelAround(next, target);
                record(
                    `Insert ${item.key} at position ${target} with label ${(items[target] as Item).label}.`,
                    1,
                    new Map([[target, "sorted"]]),
                    { op: "insert", result: true },
                );
            }
        } else if (operation.op === "delete") {
            const target = indexOf(operation.key);
            if (target >= 0) {
                items.splice(target, 1);
            }
            record(`Delete ${operation.key}; the remaining labels stay ordered.`, 5, new Map(), {
                op: "delete",
                result: true,
            });
        } else {
            const a = indexOf(operation.a);
            const b = indexOf(operation.b);
            const result = a < 0 || b < 0 ? 0 : sign((items[a] as Item).label - (items[b] as Item).label);
            record(
                `Compare ${operation.a} and ${operation.b}: label order says ${result}.`,
                6,
                new Map([[a, "comparing"], [b, "comparing"]]),
                { op: "compare", compare: result, result: true },
            );
        }
    }

    record(
        `Done – list [${items.map((item) => item.key).join(", ")}] matches its label order.`,
        7,
        new Map(),
        { op: "done", result: true },
    );

    for (const frame of frames) {
        yield frame;
    }
}

/** The Order-Maintenance List module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Comparing positions in a list is easy until the list changes. Order maintenance gives every item a number that grows with its position, so 'a before b' becomes 'label(a) < label(b)'. Inserting between two items uses the midpoint of their labels; when that gap closes, a small window of items is relabeled with fresh spacing.",
        invariants: [
            "Labels strictly increase from the head to the tail of the list.",
            "An item's label is always between the labels of its neighbors.",
            "Comparison of labels agrees with comparison of list positions.",
        ],
        correctness:
            "Insertion places the new item between its neighbors and assigns a label strictly between theirs, so the increasing-label invariant is preserved. Relabeling reassigns a contiguous window between unchanged boundary labels, keeping order inside and outside the window. Deleting an item cannot break the order of the remaining labels. Therefore label comparison always matches list order.",
        complexityRationale:
            "Comparison is one integer subtraction, O(1). Insert normally picks a midpoint, O(1); when a gap is exhausted, relabeling spreads a window of size w in O(w). Doubling the window over many insertions gives O(1) amortized per insertion. One label per item gives O(n) space.",
        uses: [
            "Maintaining ordered lists under arbitrary insertions",
            "Version control and document editing positions",
            "Sparse set and list-ranking algorithms",
            "Event ordering in distributed systems",
        ],
        references: [
            "P. F. Dietz, D. D. Sleator, Two Algorithms for Maintaining Order in a List, STOC 1987",
            "M. A. Bender et al., Two Simplified Algorithms for Maintaining Order in a List, ESA 2002",
        ],
        workedExample:
            "Start with 50, 60 labeled 16 and 32. Inserting 55 between them gives 24, then 52 gives 20, and so on. After several inserts the gap halves down to 1; a window is relabeled evenly, restoring wide gaps, and comparisons keep returning the true list order.",
    },
    id: "order-maintenance-list",
    name: "Order-Maintenance List",
    category: "data-structures",
    complexity: { time: "O(1) compare, O(1) amortized update", space: "O(n)" },
    defaultInput: { ops: DEFAULT_OPS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize an ordered list with widely spaced integer labels",
        "insert after x: find the prev and next labels around the gap",
        "if next − prev > 1: label ← a value strictly between them",
        "otherwise: relabel a window evenly between its boundary labels",
        "  if the window cannot hold distinct labels, grow or relabel the list",
        "delete x: unlink the item; other labels stay valid",
        "compare a, b: return sign(label(a) − label(b))",
        "done: label order matches list order",
    ],
};

export default module;
