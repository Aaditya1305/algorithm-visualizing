/**
 * kinetic-heap.ts – Kinetic Heap (kinetic tournament tree)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A kinetic heap maintains the minimum of a set of items that move over time.
 * Each item has a value v_i(t) = a_i + b_i·t, a straight line in time. The
 * structure is a tournament tree: every internal node stores the winner (the
 * smaller child) and a certificate time, the moment the loser would overtake
 * the winner. The smallest certificate in the tree is the next event. When it
 * fires, the tournament is recomputed along the path to the root.
 *
 * This turns a continuous problem (which item is smallest at every instant)
 * into a discrete event simulation that only touches the tree when the answer
 * actually changes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:      O(n)
 *   Each event: O(log n) to update the path to the root
 *   Space:      O(n) for the tournament tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tournament nodes are drawn as a binary tree.
 *   - The node whose certificate fires is YELLOW (comparing).
 *   - The root winner is GREEN (sorted) on the final frame.
 *   - Labels show the winning value at the current time.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The root winner is the minimum at the current time.
 *   - Between two events the winner of every subtree is unchanged.
 *   - Only lines with distinct slopes ever cross.
 */

import type {
    AlgorithmModule,
    EntityState,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface MovingItem {
    a: number;
    b: number;
}

interface TreeNode {
    winner: number;
    time: number;
}

const EPS = 1e-9;

/** Value of item `index` at time `t`. */
function valueAt(items: MovingItem[], index: number, t: number): number {
    const item = items[index];
    return item ? item.a + item.b * t : Infinity;
}

/** First time after `now` at which the loser equals the winner. */
function crossingTime(items: MovingItem[], winner: number, loser: number, now: number): number {
    const w = items[winner];
    const l = items[loser];
    if (!w || !l) {
        return Infinity;
    }
    const denominator = w.b - l.b;
    if (Math.abs(denominator) < EPS) {
        return Infinity;
    }
    const time = (l.a - w.a) / denominator;
    return time > now + EPS ? time : Infinity;
}

/** Merge two subtrees at time `now`, keeping the smaller winner. */
function combine(items: MovingItem[], left: TreeNode, right: TreeNode, now: number): TreeNode {
    if (left.winner < 0) {
        return { winner: right.winner, time: right.time };
    }
    if (right.winner < 0) {
        return { winner: left.winner, time: left.time };
    }
    const i = left.winner;
    const j = right.winner;
    const vi = valueAt(items, i, now);
    const vj = valueAt(items, j, now);
    let winner: number;
    let loser: number;
    if (vi < vj - EPS) {
        winner = i;
        loser = j;
    } else if (vj < vi - EPS) {
        winner = j;
        loser = i;
    } else {
        // A tie at `now`: the smaller slope wins immediately afterwards.
        const bi = items[i]?.b ?? 0;
        const bj = items[j]?.b ?? 0;
        if (bi < bj) {
            winner = i;
            loser = j;
        } else if (bj < bi) {
            winner = j;
            loser = i;
        } else if (i <= j) {
            winner = i;
            loser = j;
        } else {
            winner = j;
            loser = i;
        }
    }
    return { winner, time: crossingTime(items, winner, loser, now) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { items?: Array<[number, number]>; horizon?: number; maxEvents?: number } | null) ?? {};
    const rawItems: Array<[number, number]> = task.items ?? [
        [3, 0.5],
        [6, -0.4],
        [4, 0.1],
        [1, 0.8],
        [5, -0.3],
        [2, 0.2],
    ];
    const items: MovingItem[] = rawItems.slice(0, 8).map(([a, b]) => ({ a, b }));
    const horizon = typeof task.horizon === "number" ? task.horizon : 8;
    const maxEvents = Math.min(typeof task.maxEvents === "number" ? task.maxEvents : 18, 34);

    const n = items.length;
    let size = 1;
    while (size < n) {
        size *= 2;
    }
    const tree: TreeNode[] = new Array<TreeNode>(2 * size);
    for (let index = 0; index < tree.length; index += 1) {
        tree[index] = { winner: -1, time: Infinity };
    }

    let step = 0;
    let now = 0;
    let events = 0;

    const render = (
        description: string,
        codeLineNumber: number,
        hot: Set<number>,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        for (let index = 1; index < 2 * size; index += 1) {
            const node = tree[index];
            if (!node || node.winner < 0) {
                continue;
            }
            const depth = Math.floor(Math.log2(index));
            const state: EntityState = hot.has(index)
                ? "comparing"
                : index === 1
                  ? "sorted"
                  : "unvisited";
            entities.push({
                id: `kn-${index}`,
                type: "node",
                label: valueAt(items, node.winner, now).toFixed(1),
                value: valueAt(items, node.winner, now),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    depth,
                    parentId: index === 1 ? "root" : `kn-${Math.floor(index / 2)}`,
                    leaf: index >= size,
                },
            });
            if (index > 1 && (tree[Math.floor(index / 2)]?.winner ?? -1) >= 0) {
                edges.push({
                    id: `ke-${Math.floor(index / 2)}-${index}`,
                    sourceId: `kn-${Math.floor(index / 2)}`,
                    targetId: `kn-${index}`,
                    label: "",
                    state: hot.has(index) ? "active" : "idle",
                    directed: false,
                });
            }
        }
        if (entities.length === 0) {
            entities.push({
                id: "kn-empty",
                type: "node",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { depth: 0, parentId: "root", leaf: true },
            });
        }
        let minimum = Infinity;
        for (const node of tree) {
            if (node.winner >= 0) {
                minimum = Math.min(minimum, valueAt(items, node.winner, now));
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                time: Number(now.toFixed(3)),
                minValue: Number.isFinite(minimum) ? Number(minimum.toFixed(3)) : 0,
                events,
                itemCount: n,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    // Leaves.
    for (let index = 0; index < n; index += 1) {
        tree[size + index] = { winner: index, time: Infinity };
    }
    yield render(
        `${n} moving items, each with a value a + b·t – the tournament keeps the running minimum.`,
        0,
        new Set<number>(),
    );
    yield render(`Padded to ${size} leaves so the tournament tree is complete.`, 1, new Set<number>());

    // Internal certificates.
    for (let index = size - 1; index >= 1; index -= 1) {
        tree[index] = combine(
            items,
            tree[2 * index] as TreeNode,
            tree[2 * index + 1] as TreeNode,
            now,
        );
    }
    yield render(
        `Every internal node stores the smaller child and the time the loser would overtake it (root event at ${(tree[1]?.time ?? Infinity).toFixed(2)}).`,
        2,
        new Set<number>(),
    );

    // Event loop.
    while (events < maxEvents) {
        let selected = -1;
        let selectedTime = Infinity;
        for (let index = 1; index < size; index += 1) {
            const time = tree[index]?.time ?? Infinity;
            if (time < selectedTime - EPS && time <= horizon + EPS) {
                selectedTime = time;
                selected = index;
            }
        }
        if (selected < 0) {
            break;
        }

        const hot = new Set<number>();
        for (let path = selected; path >= 1; path >>= 1) {
            hot.add(path);
        }

        if (events === 0) {
            const left = tree[2 * selected] as TreeNode;
            const right = tree[2 * selected + 1] as TreeNode;
            yield render(
                `Compare the two children at t=${now.toFixed(2)}: ${left.winner} has value ${valueAt(items, left.winner, now).toFixed(2)} and ${right.winner} has value ${valueAt(items, right.winner, now).toFixed(2)}.`,
                3,
                hot,
            );
            yield render(
                `The loser catches the winner at t=${selectedTime.toFixed(2)} – that is this node's certificate.`,
                4,
                hot,
                { certificate: Number(selectedTime.toFixed(3)) },
            );
        }

        yield render(
            `Earliest event in the whole tree is at node ${selected}, firing at t=${selectedTime.toFixed(2)}.`,
            5,
            hot,
            { selectedNode: selected },
        );

        now = selectedTime;
        tree[selected] = combine(
            items,
            tree[2 * selected] as TreeNode,
            tree[2 * selected + 1] as TreeNode,
            now,
        );
        for (let parent = selected >> 1; parent >= 1; parent >>= 1) {
            tree[parent] = combine(
                items,
                tree[2 * parent] as TreeNode,
                tree[2 * parent + 1] as TreeNode,
                now,
            );
        }
        events += 1;

        yield render(
            `Advanced to t=${now.toFixed(2)} and recomputed the path to the root; the minimum is now ${valueAt(items, tree[1]?.winner ?? -1, now).toFixed(2)}.`,
            6,
            hot,
        );
    }

    const winner = tree[1]?.winner ?? -1;
    yield render(
        `Done after ${events} event(s): the root holds the minimum, ${winner >= 0 ? valueAt(items, winner, now).toFixed(2) : "none"}, at t=${now.toFixed(2)}.`,
        7,
        new Set<number>([1]),
        { finalWinner: winner },
    );
}

/** The Kinetic Heap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Items move linearly in time, so the identity of the minimum only changes when two lines cross. A tournament tree stores at each node the current winner and the next crossing time of its children. Firing the earliest crossing and repairing the path to the root replays exactly the moments the minimum changes.",
        invariants: [
            "Each internal node holds the smaller of its two children at the current time.",
            "Each certificate time is the next moment that node's winner can change.",
            "The root winner is the global minimum at the current time.",
        ],
        correctness:
            "Between the current time and the smallest certificate in the tree, no pair of children exchanges order, so every stored winner stays valid. When the smallest certificate fires, the affected node is the only place where the stored winner can be wrong; recomputing it and its ancestors restores the invariant. Induction over events therefore keeps the root equal to the true minimum at all times.",
        complexityRationale:
            "Building the tree touches each node once, O(n). An event changes one leaf-to-root path of length O(log n), and there are at most one event per pairwise crossing, so the simulation is output-sensitive in the number of events. The tree stores O(n) nodes.",
        uses: [
            "Kinetic data structures for moving points in computational geometry",
            "Event-driven collision and sweep simulation",
            "Maintaining the minimum of time-varying priorities",
        ],
        references: [
            "J. Basch, L. J. Guibas, and J. Hershberger, Data Structures for Mobile Data, Journal of Algorithms 1999",
            "M. de Berg et al., Computational Geometry: Algorithms and Applications, kinetic sorting section",
        ],
        workedExample:
            "With values 3+0.5t, 6-0.4t, and 1+0.8t, the initial minimum is 1 at t=0. The first crossing is where 3+0.5t meets 1+0.8t, at about t=6.67; until then the root reports 1+0.8t. Firing that event swaps the winner of the affected node and updates the certificates on the path to the root.",
    },
    id: "kinetic-heap",
    name: "Kinetic Heap",
    category: "data-structures",
    complexity: { time: "O(log n) per event", space: "O(n)" },
    defaultInput: {
        items: [
            [3, 0.5],
            [6, -0.4],
            [4, 0.1],
            [1, 0.8],
            [5, -0.3],
            [2, 0.2],
        ],
        horizon: 8,
        maxEvents: 18,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "initialize n moving items with value a_i + b_i·t",
        "pad to a power of two and place each item in one leaf",
        "at every internal node keep the smaller child and its overtake time",
        "compare the two child values at the current time t",
        "compute when the loser catches the winner",
        "repeatedly take the earliest overtake event in the tree",
        "advance t to that event and recompute the node and its ancestors",
        "done: the root is the minimum at every time up to the horizon",
    ],
};

export default module;
