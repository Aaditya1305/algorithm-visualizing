/**
 * b-epsilon-tree.ts - B-epsilon Tree (write-optimized search tree).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A B-epsilon tree is a B-tree whose internal nodes carry a buffer of pending
 * messages instead of pushing every update straight to a leaf. An insert is
 * appended to the root buffer; once a buffer is full, all of its messages move
 * down one level together. Batches therefore cross each level at most once,
 * which trades a little extra space for far fewer node visits than a classic
 * B-tree on write-heavy workloads.
 *
 * The demo fixes the key universe to 0..7, uses branching factor 2, and keeps
 * at most two messages per buffer, so the tree shape is stable and the
 * flushing behavior is easy to watch. This is distinct from a plain B-tree
 * (no buffers) and from an LSM tree (levels of sorted runs, not a single tree).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log_B n) levels per operation, with buffered flushes amortized
 *   Space: O(n) keys plus O(buffer) pending messages per node
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Internal nodes show their key range; leaves show the stored keys.
 *   - The node being touched flashes COMPARING.
 *   - A node holding pending messages stays ACTIVE; settled leaves are VISITED.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Buffering batches writes, so a key crosses a level once per buffer load.
 *   - A query checks buffers newest-first from the root down to the leaf.
 *   - The shape is fixed here, isolating the buffering behavior from splits.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Message {
    op: "insert" | "delete";
    key: number;
    value: number;
}

interface BNode {
    id: number;
    depth: number;
    lo: number;
    hi: number;
    leaf: boolean;
    children: BNode[];
    buffer: Message[];
    values: Map<number, number>;
}

const UNIVERSE = 8;
const BRANCH = 2;
const LEAF_SIZE = 1;
const BUFFER_CAPACITY = 2;

function buildTree(lo: number, hi: number, depth: number, next: { id: number }): BNode {
    const node: BNode = {
        id: next.id,
        depth,
        lo,
        hi,
        leaf: hi - lo <= LEAF_SIZE,
        children: [],
        buffer: [],
        values: new Map(),
    };
    next.id += 1;
    if (!node.leaf) {
        const width = Math.ceil((hi - lo) / BRANCH);
        for (let childLo = lo; childLo < hi; childLo += width) {
            node.children.push(buildTree(childLo, Math.min(childLo + width, hi), depth + 1, next));
        }
    }
    return node;
}

function collect(node: BNode, out: BNode[] = []): BNode[] {
    out.push(node);
    for (const child of node.children) collect(child, out);
    return out;
}

function childFor(node: BNode, key: number): BNode {
    for (const child of node.children) {
        if (key >= child.lo && key < child.hi) return child;
    }
    return node.children[node.children.length - 1] as BNode;
}

function storedKeys(root: BNode): number[] {
    const keys: number[] = [];
    for (const node of collect(root)) {
        if (node.leaf) keys.push(...node.values.keys());
    }
    return keys.sort((a, b) => a - b);
}

interface BInput {
    operations?: Array<{ op?: "insert" | "delete"; key?: number; value?: number }>;
    queries?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BInput | null) ?? {};
    const operations = Array.isArray(task.operations)
        ? task.operations.slice(0, 40)
        : [
              { op: "insert" as const, key: 3, value: 30 },
              { op: "insert" as const, key: 5, value: 50 },
              { op: "insert" as const, key: 1, value: 10 },
              { op: "insert" as const, key: 7, value: 70 },
              { op: "insert" as const, key: 0, value: 0 },
              { op: "insert" as const, key: 2, value: 20 },
              { op: "delete" as const, key: 5 },
          ];
    const queries = Array.isArray(task.queries) ? task.queries.slice(0, 20) : [5, 4, 0, 2];

    const root = buildTree(0, UNIVERSE, 0, { id: 0 });
    const all = collect(root);
    let step = 0;

    const entityState = (node: BNode, highlight: Set<number>): EntityState => {
        if (highlight.has(node.id)) return "comparing";
        if (node.buffer.length > 0) return "active";
        if (node.leaf && node.values.size > 0) return "visited";
        return "unvisited";
    };

    const entities = (highlight: Set<number>): VisualEntity[] =>
        all.map((node) => ({
            id: `node-${node.id}`,
            type: "node" as const,
            label: node.leaf ? `[${node.lo}]` : `[${node.lo},${node.hi})`,
            value: node.leaf
                ? [...node.values.keys()].sort((a, b) => a - b).join(",")
                : node.buffer.length,
            state: entityState(node, highlight),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { depth: node.depth, leaf: node.leaf, buffered: node.buffer.length },
        }));

    const edges: VisualEdge[] = [];
    for (const node of all) {
        for (const child of node.children) {
            edges.push({
                id: `edge-${node.id}-${child.id}`,
                sourceId: `node-${node.id}`,
                targetId: `node-${child.id}`,
                label: "",
                state: "idle",
                directed: true,
            });
        }
    }

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<number>,
        meta: VisualFrame["meta"],
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(highlight),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                buffered: all.reduce((sum, node) => sum + node.buffer.length, 0),
                stored: storedKeys(root).join(","),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    const flush = function* (node: BNode): Generator<VisualFrame> {
        if (node.buffer.length <= BUFFER_CAPACITY) return;
        if (node.leaf) {
            const applied = node.buffer.length;
            for (const message of node.buffer) {
                if (message.op === "insert") node.values.set(message.key, message.value);
                else node.values.delete(message.key);
            }
            node.buffer = [];
            const keys = [...node.values.keys()].sort((a, b) => a - b);
            yield snap(
                `Flush leaf [${node.lo}]: apply ${applied} message(s); stored keys ${keys.join(", ") || "none"}.`,
                3,
                new Set([node.id]),
                { node: node.id },
            );
            return;
        }
        const moved = node.buffer.length;
        const messages = node.buffer;
        node.buffer = [];
        for (const message of messages) childFor(node, message.key).buffer.push(message);
        yield snap(
            `Flush node [${node.lo},${node.hi}): push ${moved} message(s) one level down.`,
            2,
            new Set([node.id]),
            { node: node.id, moved },
        );
        for (const child of node.children) {
            if (child.buffer.length > BUFFER_CAPACITY) yield* flush(child);
        }
    };

    const apply = function* (message: Message): Generator<VisualFrame> {
        root.buffer.push(message);
        yield snap(
            `${message.op === "insert" ? "Insert" : "Delete"} key ${message.key}: append to the root buffer (${root.buffer.length} message(s)).`,
            1,
            new Set([root.id]),
            { key: message.key, buffered: root.buffer.length },
        );
        if (root.buffer.length > BUFFER_CAPACITY) yield* flush(root);
    };

    const query = function* (key: number): Generator<VisualFrame> {
        let node = root;
        while (true) {
            yield snap(
                `Query ${key}: inspect the buffer of node [${node.lo},${node.hi === node.lo + 1 ? node.lo + 1 : node.hi}) newest-first.`,
                4,
                new Set([node.id]),
                { query: key, node: node.id },
            );
            let hit: Message | undefined;
            for (let index = node.buffer.length - 1; index >= 0; index -= 1) {
                const message = node.buffer[index];
                if (message && message.key === key) {
                    hit = message;
                    break;
                }
            }
            if (hit) {
                const present = hit.op === "insert";
                yield snap(
                    `Query ${key}: the buffered message says ${present ? `present with value ${hit.value}` : "deleted"}.`,
                    5,
                    new Set([node.id]),
                    { query: key, present, value: present ? hit.value : -1 },
                );
                return;
            }
            if (node.leaf) {
                const present = node.values.has(key);
                const value = present ? (node.values.get(key) as number) : -1;
                yield snap(
                    `Query ${key}: no buffered message; the leaf says ${present ? `present with value ${value}` : "absent"}.`,
                    5,
                    new Set([node.id]),
                    { query: key, present, value },
                );
                return;
            }
            node = childFor(node, key);
        }
    };

    yield snap(
        `B-epsilon tree over keys 0..${UNIVERSE - 1}: buffers batch messages, capacity ${BUFFER_CAPACITY}.`,
        0,
        new Set(),
        { capacity: BUFFER_CAPACITY },
    );

    for (const operation of operations) {
        const key = Math.trunc(operation.key ?? 0);
        if (key < 0 || key >= UNIVERSE) continue;
        if (operation.op === "delete") {
            yield* apply({ op: "delete", key, value: 0 });
        } else {
            yield* apply({ op: "insert", key, value: Math.trunc(operation.value ?? key) });
        }
    }

    for (const key of queries) {
        if (key < 0 || key >= UNIVERSE) continue;
        yield* query(key);
    }

    yield snap(
        `Drain the remaining buffers: every leaf applies its pending messages to the stored map.`,
        3,
        new Set(),
        { draining: true },
    );
    const force = (node: BNode): void => {
        if (node.leaf) {
            for (const message of node.buffer) {
                if (message.op === "insert") node.values.set(message.key, message.value);
                else node.values.delete(message.key);
            }
            node.buffer = [];
            return;
        }
        for (const message of node.buffer) childFor(node, message.key).buffer.push(message);
        node.buffer = [];
        for (const child of node.children) force(child);
    };
    force(root);

    yield snap(
        `Done: all buffers drained; stored keys ${storedKeys(root).join(", ") || "none"}.`,
        6,
        new Set(),
        { drained: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A B-epsilon tree puts a small buffer in every internal node. Updates are queued at the root and only travel downward when a buffer fills, so many updates share one trip through each level. Reads walk from the root to a leaf and check the buffers they pass, newest first, before consulting the leaf itself.",
        invariants: [
            "Messages in a buffer are ordered oldest to newest, and a parent buffer is newer than any buffer below it.",
            "A query that finds a message for its key stops there, because that message is the most recent one.",
            "Every inserted key eventually reaches a leaf when buffers are drained.",
            "Flushing a node never changes the shape of the tree in this fixed-universe model.",
        ],
        correctness:
            "Each message is appended in program order and pushed down without being reordered, so along any root-to-leaf path messages are newer the higher they sit. A query scans that path from the root down and returns the first match, which is exactly the latest operation on the key; if there is no match, the leaf map holds the result of all older operations. Draining at the end empties every buffer, so the leaf maps equal the full sequence of operations.",
        complexityRationale:
            "A tree with branching factor B has O(log_B n) levels. With buffers of size B^epsilon, a batch of updates crosses a level in one flush, giving O((log_B n) / epsilon) amortized I/O per update and O(n) space for the keys.",
        uses: [
            "Write-optimized key-value stores and file systems",
            "Databases that need fast batched inserts and range scans",
            "Teaching the gap between cache-aware B-trees and write-optimized trees",
        ],
        references: [
            "Bender, Farach-Colton, Jannen, et al., An Introduction to B-epsilon Trees and Write-Optimization, 2015",
            "Bayer and McCreight, Organization and Maintenance of Large Ordered Indices, 1972",
        ],
        workedExample:
            "Insert keys 3 and 5 into an empty tree with buffer capacity 2: the root buffer holds both. A third insert overflows it, so all three messages move to the two children in one flush; the child covering 0..3 receives keys 0 and 3 while the child covering 4..7 receives 5. A query for 5 checks the root buffer, then the right child buffer, and finds the insert before ever touching a leaf.",
    },
    id: "b-epsilon-tree",
    name: "B-epsilon Tree",
    category: "data-structures",
    complexity: { time: "O((log_B n) / epsilon) amortized", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "insert", key: 3, value: 30 },
            { op: "insert", key: 5, value: 50 },
            { op: "insert", key: 1, value: 10 },
            { op: "insert", key: 7, value: 70 },
            { op: "insert", key: 0, value: 0 },
            { op: "insert", key: 2, value: 20 },
            { op: "delete", key: 5 },
        ],
        queries: [5, 4, 0, 2],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "build the tree; every internal node holds a buffer of pending messages",
        "insert: append the message to the root buffer",
        "if a buffer exceeds capacity: flush every message to its child",
        "at a leaf: apply buffered inserts and deletes to the stored map",
        "query: walk from root to leaf, checking buffers newest-first",
        "the first message for the key decides; otherwise read the leaf",
        "done: batching lets each key cross a level once per buffer load",
    ],
};

export default module;
