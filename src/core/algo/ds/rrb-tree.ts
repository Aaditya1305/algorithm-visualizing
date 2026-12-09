/**
 * rrb-tree.ts – RRB Tree (Relaxed Radix Balanced sequence)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A persistent vector stores a sequence in a wide, fixed-branching trie, which
 * makes indexing fast but concatenation expensive: two vectors of different
 * heights cannot simply be joined. The RRB tree relaxes the fullness rule.
 * Nodes may be underfull, each branch keeps a cumulative size table, and
 * concatenation descends the spine of the taller tree until the heights match,
 * then joins the children into one relaxed node. Overfull nodes are split into
 * two balanced halves. Old versions share every untouched subtree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) index and amortized O(log n) push / concat
 *   Space: O(n) shared across versions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Leaves hold a run of values, branches hold children.
 *   - Branch labels show their child count and total size.
 *   - The node visited by an index query is YELLOW (comparing).
 *   - Newly created roots are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In-order traversal of the tree is exactly the logical sequence.
 *   - A branch's size table is nondecreasing and its last entry is its size.
 *   - Nodes are never mutated, so every earlier version stays valid.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const MAX_LEAF = 3;
const MAX_BRANCH = 3;

interface Leaf {
    kind: "leaf";
    id: string;
    items: number[];
}

interface Branch {
    kind: "branch";
    id: string;
    children: RrbNode[];
    sizes: number[];
}

type RrbNode = Leaf | Branch;

interface RrbTask {
    values?: number[];
    pushes?: number[];
    other?: number[];
    queries?: number[];
}

let counter = 0;

function leaf(items: number[]): Leaf {
    return { kind: "leaf", id: `n-${counter++}`, items };
}

function branch(children: RrbNode[]): Branch {
    const sizes: number[] = [];
    let total = 0;
    for (const child of children) {
        total += sizeOf(child);
        sizes.push(total);
    }
    return { kind: "branch", id: `n-${counter++}`, children, sizes };
}

function sizeOf(node: RrbNode): number {
    return node.kind === "leaf" ? node.items.length : (node.sizes[node.sizes.length - 1] ?? 0);
}

function height(node: RrbNode | null): number {
    if (node === null) {
        return -1;
    }
    if (node.kind === "leaf") {
        return 0;
    }
    return 1 + Math.max(...node.children.map(height), 0);
}

function childrenOf(node: RrbNode): RrbNode[] {
    return node.kind === "leaf" ? [node] : node.children;
}

/** Build a branch, merging small adjacent leaves and splitting when too wide. */
function makeBranch(children: RrbNode[], events: string[]): RrbNode {
    const merged: RrbNode[] = [];
    for (const child of children) {
        const previous = merged[merged.length - 1];
        if (
            previous &&
            previous.kind === "leaf" &&
            child.kind === "leaf" &&
            previous.items.length + child.items.length <= MAX_LEAF
        ) {
            merged[merged.length - 1] = leaf([...previous.items, ...child.items]);
        } else {
            merged.push(child);
        }
    }
    if (merged.length <= 1) {
        return merged[0] ?? leaf([]);
    }
    if (merged.length <= MAX_BRANCH) {
        return branch(merged);
    }
    events.push("split");
    const middle = Math.ceil(merged.length / 2);
    const left = makeBranch(merged.slice(0, middle), events);
    const right = makeBranch(merged.slice(middle), events);
    return branch([left, right]);
}

/** Concatenate two sequences, recording the structural events it performs. */
function concat(a: RrbNode | null, b: RrbNode | null, events: string[]): RrbNode | null {
    if (a === null) {
        return b;
    }
    if (b === null) {
        return a;
    }
    const ha = height(a);
    const hb = height(b);
    if (ha === hb) {
        events.push("join");
        if (a.kind === "leaf" && b.kind === "leaf") {
            const items = [...a.items, ...b.items];
            if (items.length <= MAX_LEAF) {
                return leaf(items);
            }
            return makeBranch(
                items.map((item) => leaf([item])),
                events,
            );
        }
        return makeBranch([...childrenOf(a), ...childrenOf(b)], events);
    }
    if (ha > hb) {
        events.push("descend");
        const kids = childrenOf(a).slice();
        const last = kids.pop() as RrbNode;
        kids.push(concat(last, b, events) as RrbNode);
        return makeBranch(kids, events);
    }
    events.push("descend");
    const kids = childrenOf(b).slice();
    const first = kids.shift() as RrbNode;
    kids.unshift(concat(a, first, events) as RrbNode);
    return makeBranch(kids, events);
}

function get(node: RrbNode | null, index: number, path: string[] = []): number | null {
    if (node === null || index < 0 || index >= sizeOf(node)) {
        return null;
    }
    path.push(node.id);
    if (node.kind === "leaf") {
        return node.items[index] ?? null;
    }
    let offset = 0;
    for (let i = 0; i < node.children.length; i += 1) {
        const end = node.sizes[i] ?? 0;
        if (index < end) {
            return get(node.children[i] as RrbNode, index - offset, path);
        }
        offset = end;
    }
    return null;
}

function toArray(node: RrbNode | null): number[] {
    if (node === null) {
        return [];
    }
    if (node.kind === "leaf") {
        return [...node.items];
    }
    return node.children.flatMap(toArray);
}

function build(values: number[], events: string[]): RrbNode | null {
    if (values.length === 0) {
        return null;
    }
    const leaves: RrbNode[] = [];
    for (let i = 0; i < values.length; i += MAX_LEAF) {
        leaves.push(leaf(values.slice(i, i + MAX_LEAF)));
    }
    let root: RrbNode = leaves[0] as RrbNode;
    for (let i = 1; i < leaves.length; i += 1) {
        root = concat(root, leaves[i] as RrbNode, events) as RrbNode;
    }
    return root;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RrbTask | null) ?? {};
    const values = task.values ?? [1, 2, 3, 4, 5, 6, 7, 8];
    const pushes = task.pushes ?? [9, 10, 11];
    const other = task.other ?? [12, 13, 14, 15];
    const queries = task.queries ?? [0, 4, 8, 11];

    counter = 0;
    let root: RrbNode | null = null;
    let step = 0;
    const visited = new Set<string>();
    let activeNode: string | null = null;
    let newest: string | null = null;

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];
        const visit = (node: RrbNode | null, parentId: string | null): void => {
            if (node === null) {
                return;
            }
            let state: EntityState = "unvisited";
            if (node.id === activeNode) {
                state = "comparing";
            } else if (node.id === newest) {
                state = "sorted";
            } else if (visited.has(node.id)) {
                state = "visited";
            }
            entities.push({
                id: node.id,
                type: "node",
                label:
                    node.kind === "leaf"
                        ? `[${node.items.join(",")}]`
                        : `${node.children.length}·${sizeOf(node)}`,
                value: sizeOf(node),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parentId ?? "root",
                    kind: node.kind,
                    size: sizeOf(node),
                },
            });
            if (node.kind === "branch") {
                for (const child of node.children) {
                    edges.push({
                        id: `e-${node.id}-${child.id}`,
                        sourceId: node.id,
                        targetId: child.id,
                        label: "",
                        state: "idle",
                        directed: true,
                    });
                    visit(child, node.id);
                }
            }
        };
        visit(root, null);
        if (entities.length === 0) {
            entities.push({
                id: "empty",
                type: "node",
                label: "-",
                value: 0,
                state: "unvisited",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: "root", kind: "leaf", size: 0 },
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                sequence: toArray(root).join(","),
                size: root === null ? 0 : sizeOf(root),
                height: height(root),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    const initialEvents: string[] = [];
    root = build(values, initialEvents);
    yield render(`Build the RRB tree from [${values.join(", ")}].`, 0);
    for (const event of initialEvents) {
        activeNode = root?.id ?? null;
        yield render(
            event === "descend"
                ? "Build: descend a spine while joining the initial leaves."
                : event === "join"
                  ? "Build: join two subtrees of equal height."
                  : "Build: split an overfull node into two balanced halves.",
            event === "descend" ? 4 : event === "join" ? 5 : 6,
            { event, phase: "build" },
        );
    }
    activeNode = null;
    yield render(
        root === null
            ? "Empty sequence – a single empty leaf."
            : `Size table ready: the root spans ${sizeOf(root)} elements in ${height(root) + 1} level(s).`,
        1,
    );

    for (const value of pushes) {
        const events: string[] = [];
        root = concat(root, leaf([value]), events);
        newest = root?.id ?? null;
        for (const event of events) {
            activeNode = root?.id ?? null;
            yield render(
                event === "descend"
                    ? `concat: heights differ, so descend the spine toward the shorter side before attaching ${value}.`
                    : event === "join"
                      ? `concat: heights match, join the children into one relaxed node while pushing ${value}.`
                      : `concat: the joined node is too wide, split it into two balanced halves while pushing ${value}.`,
                event === "descend" ? 4 : event === "join" ? 5 : 6,
                { event },
            );
        }
        activeNode = null;
        yield render(`push ${value} – the new root holds ${sizeOf(root as RrbNode)} elements.`, 3);
    }

    const otherEvents: string[] = [];
    const second = build(other, otherEvents);
    for (const event of otherEvents) {
        yield render(
            event === "split"
                ? `Building the second sequence splits a wide node into halves.`
                : `Building the second sequence joins children.`,
            event === "split" ? 6 : 5,
            { event, phase: "build-second" },
        );
    }
    const concatEvents: string[] = [];
    root = concat(root, second, concatEvents);
    newest = root?.id ?? null;
    for (const event of concatEvents) {
        activeNode = root?.id ?? null;
        yield render(
            event === "descend"
                ? "concat the second sequence: heights differ, descend the taller spine."
                : event === "join"
                  ? "concat the second sequence: heights match, join the children."
                  : "concat the second sequence: split an overfull node.",
            event === "descend" ? 4 : event === "join" ? 5 : 6,
            { event },
        );
    }
    activeNode = null;
    yield render(
        root === null
            ? "Concatenated sequence is empty."
            : `Concatenated sequence of size ${sizeOf(root)}.`,
        3,
    );

    visited.clear();
    for (const query of queries) {
        const path: string[] = [];
        const result = get(root, query, path);
        for (const id of path) {
            visited.add(id);
        }
        activeNode = path[path.length - 1] ?? null;
        yield render(
            `get ${query} → ${result === null ? "out of range" : result} after ${path.length} level(s).`,
            2,
            { query, result: result === null ? "null" : result },
        );
        activeNode = null;
    }

    newest = null;
    yield render(`Done: sequence [${toArray(root).join(", ")}], earlier versions unchanged.`, 7, {
        finalSize: root === null ? 0 : sizeOf(root),
    });
}

/** The RRB Tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "rrb-tree",
    name: "RRB Tree",
    category: "data-structures",
    complexity: { time: "O(log n) index, concat", space: "O(n) shared" },
    defaultInput: {
        values: [1, 2, 3, 4, 5, 6, 7, 8],
        pushes: [9, 10, 11],
        other: [12, 13, 14, 15],
        queries: [0, 4, 8, 11],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "represent the sequence as a tree of leaves and relaxed branches",
        "store a cumulative size table in every branch",
        "index i: descend into the child whose size range contains i",
        "push x: concat the tree with a one-element leaf",
        "concat(a, b): if heights differ, descend into the nearest spine child",
        "when heights match, join the children into one relaxed node",
        "if a node exceeds the maximum width, split it into two balanced children",
        "done: old versions share unchanged subtrees",
    ],
    education: {
        intuition:
            "A radix-balanced vector is fast to index because every level uses a fixed bit pattern, but that same rigidity makes concatenation hard. RRB trees keep the wide nodes and the fast indexing while allowing nodes to be partially full. A size table replaces the bit arithmetic, and concatenation simply walks down the taller spine until the two trees are the same height, then merges.",
        invariants: [
            "The in-order traversal of the tree is the logical sequence.",
            "Each branch's size table is the prefix sum of its children's sizes.",
            "A node's children are immutable once created, so versions share structure safely.",
        ],
        correctness:
            "Indexing is correct because the size table lets the search skip whole children: the first prefix sum greater than the index identifies the child, and the index is reduced by the preceding prefix sum. Concatenation places all elements of a before all elements of b: when heights differ it recurses only into the child at the boundary, and when heights match it concatenates the child lists in order. Splitting a wide node preserves the in-order sequence, only changing the tree shape.",
        complexityRationale:
            "The height is O(log n) because each branch splits when it grows past a constant width, and each concat touches one spine, O(log n) nodes. Indexing also follows one root-to-leaf path. Every operation copies only the nodes on that path, so a new version costs O(log n) space while sharing everything else.",
        uses: [
            "Immutable sequences in Clojure and Scala collections",
            "Text editors that need cheap slicing and concatenation",
            "Versioned logs where old snapshots must remain valid",
        ],
        references: [
            "Bagwell and Rompf, RRB-Vectors: Efficient, Generic, Persistent, and Purely Functional Vectors (2011)",
            "Acar, Charguéraud, and Rainey, Theory and Practice of Random-Access Lists (2013)",
        ],
        workedExample:
            "Starting from [1..8] the root is a relaxed branch with three leaves. Pushing 9 descends the right spine, joins the last leaf with the new element, and may split the root once it has five children. Concatenating with [12..15] descends the taller spine until the heights match and joins the children there. Index 11 walks the size table to the second half and then to the correct leaf.",
    },
};

export default module;
