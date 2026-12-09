/**
 * braun-tree.ts – Braun Tree (persistent random-access list)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Braun tree is a persistent binary list whose shape is completely
 * determined by its size. For a node with n elements the left subtree holds
 * the larger half, so left size is either right size or right size + 1. That
 * single invariant keeps the tree balanced without any stored height or
 * balance factor.
 *
 * `cons` inserts at the front by a clever rotation:
 *
 *     cons x Nil          = Node x Nil Nil
 *     cons x (Node y l r) = Node x (cons y r) l
 *
 * `tail` inverts that equation, and indexing follows the parity of the index:
 * odd positions live in the left subtree, positive even positions in the
 * right subtree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   cons / tail:  O(log n)
 *   index:        O(log n)
 *   Space:        O(n) per version, O(log n) new nodes per update
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every tree node is a circle labeled with its value and subtree size.
 *   - Parent → child edges are drawn by the tree layout.
 *   - The path followed by an index query is YELLOW (comparing).
 *   - The root touched by cons/tail is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - For every node, left size ≥ right size and they differ by at most one.
 *   - Old versions stay valid after an update: nodes are never mutated.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface BTNode {
    id: string;
    value: number;
    left: BTNode | null;
    right: BTNode | null;
    size: number;
}

interface BTTask {
    values?: number[];
    queries?: number[];
    tails?: number;
}

let sequence = 0;

function makeNode(value: number, left: BTNode | null, right: BTNode | null): BTNode {
    return {
        id: `bt-${sequence++}`,
        value,
        left,
        right,
        size: 1 + (left?.size ?? 0) + (right?.size ?? 0),
    };
}

/** Prepend a value, rebuilding only the right spine. */
function cons(value: number, tree: BTNode | null): BTNode {
    if (tree === null) {
        return makeNode(value, null, null);
    }
    return makeNode(value, cons(tree.value, tree.right), tree.left);
}

/** Remove the first element, rebuilding only the left spine. */
function tail(tree: BTNode | null): BTNode | null {
    if (tree === null || tree.left === null) {
        return null;
    }
    return makeNode(tree.left.value, tree.right, tail(tree.left));
}

/** Random access by parity: odd indices go left, even indices go right. */
function index(i: number, tree: BTNode | null): number | null {
    if (tree === null || i < 0 || i >= tree.size) {
        return null;
    }
    if (i === 0) {
        return tree.value;
    }
    return i % 2 === 1
        ? index((i - 1) / 2, tree.left)
        : index((i - 2) / 2, tree.right);
}

/** Flatten a Braun tree in list order, used for captions and metadata. */
function toArray(tree: BTNode | null): number[] {
    if (tree === null) {
        return [];
    }
    const out: number[] = new Array<number>(tree.size);
    for (let i = 0; i < tree.size; i += 1) {
        out[i] = index(i, tree) as number;
    }
    return out;
}

/** Build the visual entities and edges for one tree snapshot. */
function render(
    tree: BTNode | null,
    states: Map<string, EntityState> = new Map(),
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    const visit = (node: BTNode | null, parentId: string | null): void => {
        if (node === null) {
            return;
        }
        entities.push({
            id: node.id,
            type: "node",
            label: `${node.value}·${node.size}`,
            value: node.value,
            state: states.get(node.id) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root", size: node.size },
        });
        for (const [child, side] of [
            [node.left, "left"],
            [node.right, "right"],
        ] as Array<[BTNode | null, string]>) {
            if (child !== null) {
                edges.push({
                    id: `e-${node.id}-${child.id}`,
                    sourceId: node.id,
                    targetId: child.id,
                    label: side,
                    state: "idle",
                    directed: true,
                });
                visit(child, node.id);
            }
        }
    };
    visit(tree, null);

    if (entities.length === 0) {
        entities.push({
            id: "bt-empty",
            type: "node",
            label: "-",
            value: 0,
            state: "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "root", size: 0 },
        });
    }
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BTTask | null) ?? {};
    const values = (Array.isArray(task.values) ? task.values : [5, 2, 8, 1, 9]).slice(0, 8);
    const queries = (Array.isArray(task.queries) ? task.queries : [0, 1, 3, 4]).slice(0, 6);
    const tails = typeof task.tails === "number" ? Math.max(0, Math.min(task.tails, values.length)) : 2;

    sequence = 0;
    let tree: BTNode | null = null;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const { entities, edges } = render(tree, states);
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: tree?.size ?? 0,
                list: toArray(tree),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Braun tree – empty persistent list.", 0);

    for (const value of values) {
        const wasEmpty = tree === null;
        tree = cons(value, tree);
        yield emit(
            wasEmpty
                ? `cons ${value} into the empty tree – a single leaf.`
                : `cons ${value}: new root ${value}, old right subtree becomes the new left.`,
            wasEmpty ? 1 : 2,
            new Map([[tree.id, "sorted"]]),
            { inserted: value },
        );
    }

    for (let i = 0; i < tails && tree !== null; i += 1) {
        const removed = tree.value;
        tree = tail(tree);
        yield emit(
            `tail removes ${removed} and rebuilds the left spine.`,
            6,
            new Map([[tree?.id ?? "bt-empty", "sorted"]]),
            { removed },
        );
    }

    for (const query of queries) {
        let node = tree;
        let i = query;
        let found = false;
        const path = new Map<string, EntityState>();
        while (node !== null && i >= 0 && i < node.size) {
            path.set(node.id, "comparing");
            if (i === 0) {
                found = true;
                yield emit(
                    `index ${query}: i = 0, return root value ${node.value}.`,
                    3,
                    new Map(path),
                    { query, result: node.value },
                );
                break;
            }
            if (i % 2 === 1) {
                yield emit(
                    `index ${query}: i = ${i} is odd, go left with (i-1)/2 = ${(i - 1) / 2}.`,
                    4,
                    new Map(path),
                    { query, i },
                );
                node = node.left;
                i = (i - 1) / 2;
            } else {
                yield emit(
                    `index ${query}: i = ${i} is even, go right with (i-2)/2 = ${(i - 2) / 2}.`,
                    5,
                    new Map(path),
                    { query, i },
                );
                node = node.right;
                i = (i - 2) / 2;
            }
        }
        if (!found) {
            yield emit(`index ${query} is out of range.`, 3, new Map(), { query, result: null });
        }
    }

    yield emit("Done – every version of the list is still reachable.", 7, new Map(), {
        finalList: toArray(tree),
    });
}

/** The Braun Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Braun tree stores a list in a binary tree whose shape depends only on how many elements it holds: the left subtree gets the extra element when the count is odd. Because the shape is forced by the size, no balance information is stored, and a single clever rotation implements cons in logarithmic time while sharing most nodes with the previous version.",
        invariants: [
            "Left subtree size is either right subtree size or right subtree size plus one.",
            "In-order-by-parity indexing returns the list element at each position.",
            "Updates allocate new nodes along one spine and never mutate shared nodes.",
        ],
        correctness:
            "cons is defined by the rotation Node x (cons y r) l. Its left size is right size plus one exactly when the old left and right were equal, which preserves the Braun invariant. tail is the algebraic inverse of cons, so it removes the head and restores a valid Braun tree. Indexing is correct by induction on the parity rule: the rotation places odd positions in the left subtree and even positions in the right one.",
        complexityRationale:
            "cons recurses down the right spine and tail down the left spine; the size invariant bounds either spine by O(log n). Indexing halves the index at each step, also O(log n). Each update allocates one node per level, so a version costs O(log n) extra space while sharing the rest.",
        uses: [
            "Persistent vectors and random-access lists in functional languages",
            "Undo-friendly indexes in editors and interpreters",
            "Shared snapshots in concurrent data pipelines",
        ],
        references: [
            "W. Braun and M. Rem, A logarithmic implementation of flexible arrays, 1983",
            "C. Okasaki, Purely Functional Data Structures, Cambridge University Press, 1998",
        ],
        workedExample:
            "cons 5, then 2, then 8. After 5 the tree is one leaf. cons 2 gives root 2 with left 5. cons 8 rotates to root 8, left (cons 2 Nil) = 2, right 5. The list is [8, 2, 5]; index 1 is odd so it goes left, and index 2 is even so it goes right.",
    },
    id: "braun-tree",
    name: "Braun Tree",
    category: "data-structures",
    complexity: { time: "O(log n) cons, tail, index", space: "O(n) shared" },
    defaultInput: { values: [5, 2, 8, 1, 9], queries: [0, 1, 2, 4], tails: 2 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty Braun tree",
        "cons x on an empty tree returns a single leaf",
        "cons x (Node y l r) returns Node x (cons y r) l",
        "index 0 returns the root value",
        "index i odd: recurse left at (i-1)/2",
        "index i even: recurse right at (i-2)/2",
        "tail (Node _ l r) rebuilds Node (head l) r (tail l)",
        "done: old versions remain valid and unchanged",
    ],
};

export default module;
