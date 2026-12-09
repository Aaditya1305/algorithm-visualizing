/**
 * ph-tree.ts – PH-tree (bitwise multiway trie with leaf buckets)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A PH-tree stores key/value pairs in a bitwise trie whose internal nodes
 * branch on a 4-bit chunk of the key. Each internal node keeps a 16-bit bitmap
 * of which chunks are present plus a compact array of children, so sparse
 * nodes stay small. Keys that share a prefix are pushed down together and end
 * in small sorted leaf buckets; a bucket that overflows is split at the
 * highest bit where its keys differ, rounded down to a 4-bit chunk boundary.
 *
 * This is the core of the PH-tree family (Zäschke, Zimmerli, Norrie): a hybrid
 * of a Patricia trie and a quadtree with bucketed leaves. It is not the
 * binary crit-bit trie (one branching bit, no buckets) nor a spatial quadtree
 * (coordinates, not integer keys).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   get / put / remove:  O(k) chunks, k = key bits / 4
 *   Space:               O(n) entries plus O(n) trie nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Internal nodes are circles labeled `@bitPos`; their children are edges.
 *   - A leaf bucket is a circle labeled `bucket`; entries hang below it as
 *     `key:value` nodes.
 *   - The search path is YELLOW (comparing); an inserted entry is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every entry appears exactly once, under the chunks of its key.
 *   - A missing bitmap bit means the whole chunk range is absent.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const BUCKET = 4;
const CHUNK = 16;

type Entry = [number, number];

interface Leaf {
    kind: "leaf";
    id: string;
    entries: Entry[];
}

interface Internal {
    kind: "internal";
    id: string;
    bitPos: number;
    bitmap: number;
    children: Array<Node | null>;
}

type Node = Leaf | Internal;

type PhOp =
    | { op: "put"; key: number; value: number }
    | { op: "get"; key: number }
    | { op: "remove"; key: number };

interface PhTask {
    operations?: PhOp[];
}

let sequence = 0;

function makeLeaf(entries: Entry[] = []): Leaf {
    return { kind: "leaf", id: `ph-${sequence++}`, entries };
}

function makeInternal(bitPos: number): Internal {
    return {
        kind: "internal",
        id: `ph-${sequence++}`,
        bitPos,
        bitmap: 0,
        children: new Array<Node | null>(CHUNK).fill(null),
    };
}

function chunkOf(key: number, bitPos: number): number {
    return (key >>> bitPos) & (CHUNK - 1);
}

/** Split an overfull bucket at the highest differing 4-bit chunk. */
function splitLeaf(leaf: Leaf, created: Internal[]): Node {
    const entries = [...leaf.entries];
    let diff = 0;
    const first = entries[0]?.[0] ?? 0;
    for (const [key] of entries) {
        diff |= first ^ key;
    }
    const highest = diff === 0 ? 0 : 31 - Math.clz32(diff);
    const bitPos = Math.max(0, Math.floor(highest / 4) * 4);
    const node = makeInternal(bitPos);
    created.push(node);

    for (const [key, value] of entries) {
        const chunk = chunkOf(key, bitPos);
        let child = node.children[chunk] ?? null;
        if (child === null) {
            child = makeLeaf();
            node.children[chunk] = child;
            node.bitmap |= 1 << chunk;
        }
        if (child.kind === "leaf") {
            child.entries.push([key, value]);
        }
    }

    for (let chunk = 0; chunk < CHUNK; chunk += 1) {
        const child = node.children[chunk] ?? null;
        if (child !== null && child.kind === "leaf" && child.entries.length > BUCKET) {
            node.children[chunk] = splitLeaf(child, created);
        }
    }
    return node;
}

function insert(node: Node, key: number, value: number, created: Internal[]): Node {
    if (node.kind === "leaf") {
        const existing = node.entries.find(([candidate]) => candidate === key);
        if (existing) {
            existing[1] = value;
        } else {
            node.entries.push([key, value]);
            node.entries.sort((a, b) => a[0] - b[0]);
        }
        return node.entries.length > BUCKET ? splitLeaf(node, created) : node;
    }
    const chunk = chunkOf(key, node.bitPos);
    const child = node.children[chunk] ?? null;
    if (child === null) {
        const leaf = makeLeaf([[key, value]]);
        node.children[chunk] = leaf;
        node.bitmap |= 1 << chunk;
        return node;
    }
    node.children[chunk] = insert(child, key, value, created);
    return node;
}

function lookup(node: Node | null, key: number): number | null {
    let current = node;
    while (current !== null) {
        if (current.kind === "leaf") {
            const found = current.entries.find(([candidate]) => candidate === key);
            return found ? found[1] : null;
        }
        current = current.children[chunkOf(key, current.bitPos)] ?? null;
    }
    return null;
}

function remove(node: Node, key: number): boolean {
    if (node.kind === "leaf") {
        const at = node.entries.findIndex(([candidate]) => candidate === key);
        if (at < 0) {
            return false;
        }
        node.entries.splice(at, 1);
        return true;
    }
    const chunk = chunkOf(key, node.bitPos);
    const child = node.children[chunk] ?? null;
    if (child === null) {
        return false;
    }
    const removed = remove(child, key);
    const empty = child.kind === "leaf" ? child.entries.length === 0 : child.bitmap === 0;
    if (removed && empty) {
        node.children[chunk] = null;
        node.bitmap &= ~(1 << chunk);
    }
    return removed;
}

function collect(node: Node | null, out: Entry[]): void {
    if (node === null) {
        return;
    }
    if (node.kind === "leaf") {
        out.push(...node.entries);
        return;
    }
    for (const child of node.children) {
        collect(child, out);
    }
}

function pathFor(root: Node, key: number): Set<string> {
    const path = new Set<string>();
    let node: Node | null = root;
    while (node !== null) {
        path.add(node.id);
        if (node.kind === "leaf") {
            const entry = node.entries.find(([candidate]) => candidate === key);
            if (entry) {
                path.add(`entry-${key}`);
            }
            break;
        }
        node = node.children[chunkOf(key, node.bitPos)] ?? null;
    }
    return path;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PhTask | null) ?? {};
    const operations: PhOp[] = Array.isArray(task.operations)
        ? task.operations.slice(0, 30)
        : [
              { op: "put", key: 1, value: 10 },
              { op: "put", key: 17, value: 20 },
              { op: "put", key: 33, value: 30 },
              { op: "put", key: 49, value: 40 },
              { op: "put", key: 65, value: 50 },
              { op: "get", key: 17 },
              { op: "get", key: 18 },
              { op: "remove", key: 33 },
              { op: "get", key: 33 },
              { op: "put", key: 17, value: 25 },
              { op: "remove", key: 999 },
          ];

    sequence = 0;
    let root: Node = makeLeaf();
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string> = new Set(),
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        const edges: VisualEdge[] = [];

        const visit = (node: Node, parentId: string | null): void => {
            entities.push({
                id: node.id,
                type: "node",
                label: node.kind === "leaf" ? `bucket(${node.entries.length})` : `@${node.bitPos}`,
                value: node.kind === "leaf" ? node.entries.length : node.bitPos,
                state: states.get(node.id) ?? (highlight.has(node.id) ? "comparing" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parentId ?? "root",
                    kind: node.kind,
                    bitPos: node.kind === "internal" ? node.bitPos : -1,
                    bitmap: node.kind === "internal" ? node.bitmap : 0,
                },
            });
            if (node.kind === "leaf") {
                for (const [key, value] of node.entries) {
                    const entryId = `entry-${key}`;
                    entities.push({
                        id: entryId,
                        type: "node",
                        label: `${key}:${value}`,
                        value,
                        state: states.get(entryId) ?? (highlight.has(entryId) ? "comparing" : "unvisited"),
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { parentId: node.id, key },
                    });
                    edges.push({
                        id: `e-${node.id}-${entryId}`,
                        sourceId: node.id,
                        targetId: entryId,
                        label: "",
                        state: "idle",
                        directed: true,
                    });
                }
                return;
            }
            node.children.forEach((child, chunk) => {
                if (child !== null) {
                    edges.push({
                        id: `e-${node.id}-${child.id}`,
                        sourceId: node.id,
                        targetId: child.id,
                        label: String(chunk),
                        state: "idle",
                        directed: true,
                    });
                    visit(child, node.id);
                }
            });
        };
        visit(root, null);

        const entries: Entry[] = [];
        collect(root, entries);
        entries.sort((a, b) => a[0] - b[0]);
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: entries.length,
                map: entries.map(([key, value]) => `${key}:${value}`),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("PH-tree – empty leaf bucket.", 0);

    for (let opIndex = 0; opIndex < operations.length; opIndex += 1) {
        const operation = operations[opIndex] as PhOp;
        const path = pathFor(root, operation.key);
        if (opIndex === 0) {
            yield emit(
                `read the root chunk of ${operation.key} (${chunkOf(operation.key, 0)} at the root)`,
                1,
                path,
            );
        }
        yield emit(
            `${operation.op} ${operation.key}: descend by 4-bit chunks, testing the node bitmap.`,
            2,
            path,
        );

        if (operation.op === "get") {
            const value = lookup(root, operation.key);
            yield emit(
                value === null
                    ? `get ${operation.key}: the bitmap has no child for that chunk – absent.`
                    : `get ${operation.key}: found value ${value}.`,
                value === null ? 3 : 4,
                path,
                new Map([[`entry-${operation.key}`, value === null ? "error" : "sorted"]]),
                { opIndex, key: operation.key, value: value ?? null },
            );
            continue;
        }

        if (operation.op === "remove") {
            const removed = remove(root, operation.key);
            yield emit(
                `remove ${operation.key}: ${removed ? "deleted and empty children cleared" : "not present"}.`,
                8,
                path,
                new Map([["root", "unvisited"]]),
                { opIndex, key: operation.key, removed },
            );
            continue;
        }

        const created: Internal[] = [];
        root = insert(root, operation.key, operation.value, created);
        const bucketPath = pathFor(root, operation.key);
        yield emit(
            `put ${operation.key}=${operation.value}: stored in its leaf bucket.`,
            5,
            bucketPath,
            new Map([[`entry-${operation.key}`, "sorted"]]),
            { opIndex, key: operation.key, value: operation.value },
        );
        if (created.length > 0) {
            const node = created[0] as Internal;
            yield emit(
                `bucket overflowed: find the highest differing bit and split at chunk ${node.bitPos}.`,
                6,
                new Set([node.id]),
            );
            yield emit(
                `new 16-way internal node @${node.bitPos} with bitmap ${node.bitmap}.`,
                7,
                new Set([node.id]),
                new Map([[node.id, "sorted"]]),
            );
        }
    }

    yield emit("Done – final key/value map reported.", 9);
}

/** The PH-tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A PH-tree is a bitwise trie with two space tricks: internal nodes branch on a whole 4-bit chunk using a bitmap instead of storing 16 pointers, and leaves pack several keys into one bucket. Keys sharing a prefix travel together, and a bucket splits only when it overflows, at the highest bit where its keys disagree rounded down to a chunk boundary. It behaves like a Patricia trie for prefixes and like a quadtree for the branching.",
        invariants: [
            "Every stored entry sits below the chunks of its own key.",
            "A clear bitmap bit means no key with that chunk exists in the node.",
            "A leaf bucket holds at most four entries unless all keys are identical.",
        ],
        correctness:
            "Lookup follows exactly the chunks of the key; it reaches a leaf only when every chunk matched, and then finds the key in the bucket if it was stored. Insertion descends the same way and either updates an existing entry or adds one. When a bucket overflows, all its keys are redistributed by their chunk at the split position, which is chosen where at least two keys differ, so no key is lost and each child is smaller. Deletion removes the entry and clears a child whose bitmap becomes empty.",
        complexityRationale:
            "A 16-bit key has four 4-bit chunks, so a lookup visits at most four internal nodes plus one bucket, O(1) for fixed-width keys and O(k) in general. Each entry is stored once and each trie node has at least two children, so there are O(n) nodes. Bitmap operations are single machine words.",
        uses: [
            "Main-memory key-value indexes",
            "Spatial indexes after mapping coordinates through a Z-order curve",
            "Multicore read-mostly dictionaries with versioned nodes",
        ],
        references: [
            "T. Zäschke, C. Zimmerli, M. C. Norrie, The PH-Tree: A Space-Efficient Storage Structure and Multi-Dimensional Index, SIGMOD 2014",
            "D. R. Morrison, PATRICIA – Practical Algorithm to Retrieve Information Coded in Alphanumeric, JACM 1968",
        ],
        workedExample:
            "Insert 1, 17, 33, 49, 65. Keys 1, 17, 33, 49 all share the top chunks until the bucket fills; inserting 65 overflows it. The keys differ most at bit 6, so the bucket splits at chunk 0 (bits 4..7): 1 and 17 group by low chunks while 33, 49, 65 separate. Later, removing 33 clears its leaf and the parent bitmap bit, and a get for 33 reports absent.",
    },
    id: "ph-tree",
    name: "PH-tree",
    category: "data-structures",
    complexity: { time: "O(k) chunks per operation", space: "O(n)" },
    defaultInput: {
        operations: [
            { op: "put", key: 1, value: 10 },
            { op: "put", key: 17, value: 20 },
            { op: "put", key: 33, value: 30 },
            { op: "put", key: 49, value: 40 },
            { op: "put", key: 65, value: 50 },
            { op: "get", key: 17 },
            { op: "get", key: 18 },
            { op: "remove", key: 33 },
            { op: "get", key: 33 },
            { op: "put", key: 17, value: 25 },
            { op: "remove", key: 999 },
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty leaf bucket",
        "read the 4-bit chunk at the node's branching position",
        "internal node: test the chunk against the 16-bit bitmap",
        "if the child is missing, the key is absent",
        "otherwise descend into the child",
        "leaf: insert or update the key in the sorted bucket",
        "if the bucket overflows, find the highest differing bit",
        "split into a 16-way internal node at that chunk",
        "delete: remove the key and clear empty children",
        "done: report the final key/value map",
    ],
};

export default module;
