/**
 * exponential-tree.ts – Exponential Tree (predecessor structure)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An exponential tree is a trie whose fan-out grows exponentially with depth.
 * Over a 7-bit universe the chunks are 1, 2, and 4 bits wide, so the fan-outs
 * are 2, 4, and 16 and the height is only three. Each internal node keeps an
 * array of children plus the minimum and maximum key in its subtree. A lookup
 * reads one chunk per level; a predecessor first follows the target chunk and,
 * when that subtree is empty or yields nothing, falls back to the maximum of
 * the nearest non-empty sibling on the left. The exponentially growing fan-out
 * is what makes the height logarithmic in the bit length of the universe.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   membership:    O(log u) levels
 *   predecessor:   O(log u) levels plus a sibling scan
 *   Space:         O(n log u)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Internal nodes are circles labeled with the key range they cover.
 *   - Leaves are circles labeled `key+` when present and `key-` when empty.
 *   - The search path is YELLOW (comparing); the answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A node's min and max equal the extremes of the present leaves below it.
 *   - Predecessor returns the largest stored key not exceeding the query.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

const CHUNK_BITS = [1, 2, 4] as const;
const CHUNK_OFFSET = [6, 4, 0] as const;
const FANOUT = [2, 4, 16] as const;
const UNIVERSE = 128;

interface ETNode {
    depth: number;
    prefix: number;
    children: Array<ETNode | null>;
    present: boolean;
    count: number;
    min: number | null;
    max: number | null;
}

interface ETTask {
    insert?: number[];
    remove?: number[];
    queries?: number[];
}

function makeNode(depth: number, prefix: number): ETNode {
    return {
        depth,
        prefix,
        children: depth < 3 ? new Array<ETNode | null>(FANOUT[depth] as number).fill(null) : [],
        present: false,
        count: 0,
        min: null,
        max: null,
    };
}

function nodeId(node: ETNode): string {
    return `et-${node.depth}-${node.prefix}`;
}

function keyOf(node: ETNode): number {
    return node.prefix;
}

function chunkOf(key: number, depth: number): number {
    return (key >>> (CHUNK_OFFSET[depth] as number)) & ((FANOUT[depth] as number) - 1);
}

function insert(node: ETNode, key: number, created: ETNode[]): void {
    node.count += 1;
    if (node.depth === 3) {
        node.present = true;
        node.min = key;
        node.max = key;
        return;
    }
    const chunk = chunkOf(key, node.depth);
    let child = node.children[chunk] ?? null;
    if (child === null) {
        child = makeNode(node.depth + 1, (node.prefix << (CHUNK_BITS[node.depth] as number)) | chunk);
        node.children[chunk] = child;
        created.push(child);
    }
    insert(child, key, created);
    node.min = node.min === null ? key : Math.min(node.min, key);
    node.max = node.max === null ? key : Math.max(node.max, key);
}

function recompute(node: ETNode): void {
    let count = 0;
    let min: number | null = null;
    let max: number | null = null;
    node.children.forEach((child) => {
        if (child === null) {
            return;
        }
        count += child.count;
        if (child.min !== null) {
            min = min === null ? child.min : Math.min(min, child.min);
        }
        if (child.max !== null) {
            max = max === null ? child.max : Math.max(max, child.max);
        }
    });
    node.count = count;
    node.min = min;
    node.max = max;
}

function remove(node: ETNode, key: number): boolean {
    if (node.depth === 3) {
        if (!node.present) {
            return false;
        }
        node.present = false;
        node.count = 0;
        node.min = null;
        node.max = null;
        return true;
    }
    const chunk = chunkOf(key, node.depth);
    const child = node.children[chunk] ?? null;
    if (child === null || !remove(child, key)) {
        return false;
    }
    if (child.count === 0) {
        node.children[chunk] = null;
    }
    recompute(node);
    return true;
}

function has(node: ETNode | null, key: number): boolean {
    if (node === null) {
        return false;
    }
    if (node.depth === 3) {
        return node.present;
    }
    return has(node.children[chunkOf(key, node.depth)] ?? null, key);
}

function predecessor(node: ETNode | null, key: number): number | null {
    if (node === null) {
        return null;
    }
    if (node.depth === 3) {
        return node.present ? keyOf(node) : null;
    }
    const chunk = chunkOf(key, node.depth);
    const exact = predecessor(node.children[chunk] ?? null, key);
    if (exact !== null) {
        return exact;
    }
    for (let c = chunk - 1; c >= 0; c -= 1) {
        const sibling = node.children[c] ?? null;
        if (sibling !== null && sibling.max !== null) {
            return sibling.max;
        }
    }
    return null;
}

function successor(node: ETNode | null, key: number): number | null {
    if (node === null) {
        return null;
    }
    if (node.depth === 3) {
        return node.present ? keyOf(node) : null;
    }
    const chunk = chunkOf(key, node.depth);
    const exact = successor(node.children[chunk] ?? null, key);
    if (exact !== null) {
        return exact;
    }
    for (let c = chunk + 1; c < (FANOUT[node.depth] as number); c += 1) {
        const sibling = node.children[c] ?? null;
        if (sibling !== null && sibling.min !== null) {
            return sibling.min;
        }
    }
    return null;
}

/** Path of node ids followed by a key, used to highlight a lookup. */
function pathFor(root: ETNode, key: number): string[] {
    const path: string[] = [];
    let node: ETNode | null = root;
    let depth = 0;
    while (node !== null) {
        path.push(nodeId(node));
        if (node.depth === 3) {
            break;
        }
        node = node.children[chunkOf(key, depth)] ?? null;
        depth += 1;
    }
    return path;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ETTask | null) ?? {};
    const insertKeys = (Array.isArray(task.insert) ? task.insert : [1, 2, 3, 10, 11, 100, 101])
        .map((key) => ((key % UNIVERSE) + UNIVERSE) % UNIVERSE)
        .slice(0, 16);
    const removeKeys = (Array.isArray(task.remove) ? task.remove : [10, 11])
        .map((key) => ((key % UNIVERSE) + UNIVERSE) % UNIVERSE)
        .slice(0, 8);
    const queries = (Array.isArray(task.queries) ? task.queries : [0, 5, 10, 50, 127])
        .map((key) => ((key % UNIVERSE) + UNIVERSE) % UNIVERSE)
        .slice(0, 8);

    const root = makeNode(0, 0);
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

        const visit = (node: ETNode, parentId: string | null): void => {
            const id = nodeId(node);
            const remaining = node.depth < 3
                ? (CHUNK_OFFSET[node.depth] as number) + (CHUNK_BITS[node.depth] as number)
                : 0;
            const low = node.depth < 3 ? node.prefix << remaining : keyOf(node);
            const high = node.depth < 3 ? low + (1 << remaining) - 1 : keyOf(node);
            entities.push({
                id,
                type: "node",
                label: node.depth < 3
                    ? `${low}..${high}`
                    : `${keyOf(node)}${node.present ? "+" : "-"}`,
                value: node.depth < 3 ? node.count : keyOf(node),
                state: states.get(id) ?? (highlight.has(id) ? "comparing" : "unvisited"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    parentId: parentId ?? "root",
                    depth: node.depth,
                    count: node.count,
                    min: node.min ?? -1,
                    max: node.max ?? -1,
                },
            });
            node.children.forEach((child) => {
                if (child !== null) {
                    const childId = nodeId(child);
                    edges.push({
                        id: `e-${id}-${childId}`,
                        sourceId: id,
                        targetId: childId,
                        label: "",
                        state: "idle",
                        directed: true,
                    });
                    visit(child, id);
                }
            });
        };
        visit(root, null);

        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: root.count,
                min: root.min ?? null,
                max: root.max ?? null,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Exponential tree – empty over the 7-bit universe 0..127.", 0);

    const stored: number[] = [];

    for (const key of insertKeys) {
        if (stored.includes(key)) {
            continue;
        }
        const created: ETNode[] = [];
        insert(root, key, created);
        stored.push(key);
        stored.sort((a, b) => a - b);

        const path = pathFor(root, key);
        for (let depth = 0; depth < path.length; depth += 1) {
            const id = path[depth] as string;
            if (depth === 0) {
                yield emit(
                    `insert ${key}: read the 1-bit chunk ${chunkOf(key, 0)} at the root.`,
                    1,
                    new Set(path.slice(0, depth + 1)),
                );
            }
            yield emit(
                `insert ${key}: descend to depth ${depth} (${path.length - 1} levels total).`,
                2,
                new Set(path.slice(0, depth + 1)),
            );
        }
        if (created.length > 0) {
            yield emit(
                `insert ${key}: ${created.length} missing child node(s) created along the path.`,
                4,
                new Set(created.map(nodeId)),
                new Map(created.map((node) => [nodeId(node), "active"] as [string, EntityState])),
            );
        }
        const leaf = path[path.length - 1] as string;
        yield emit(`insert ${key}: leaf now present.`, 3, new Set([leaf]), new Map([[leaf, "sorted"]]));
    }

    for (const key of removeKeys) {
        const removed = remove(root, key);
        const at = stored.indexOf(key);
        if (at >= 0) {
            stored.splice(at, 1);
        }
        yield emit(
            `remove ${key}: ${removed ? "found and cleared" : "not present"}; prune empty nodes.`,
            7,
            new Set(pathFor(root, key)),
            new Map(),
            { key, removed },
        );
    }

    for (const key of queries) {
        const member = has(root, key);
        yield emit(
            `contains ${key}: ${member}.`,
            3,
            new Set(pathFor(root, key)),
            new Map(),
            { query: key, member },
        );

        const before = predecessor(root, key);
        yield emit(
            `predecessor ${key}: descend, then fall back to the previous non-empty sibling -> ${before ?? "none"}.`,
            5,
            new Set(pathFor(root, key)),
            new Map(),
            { query: key, predecessor: before ?? null },
        );

        const after = successor(root, key);
        yield emit(
            `successor ${key}: descend, then fall back to the next non-empty sibling -> ${after ?? "none"}.`,
            6,
            new Set(pathFor(root, key)),
            new Map(),
            { query: key, successor: after ?? null },
        );
    }

    yield emit("Done – membership, predecessor, and successor all answered.", 8, new Set(), new Map(), {
        finalKeys: stored,
    });
}

/** The Exponential Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An exponential tree is a trie whose fan-out doubles with depth: one bit at the root, then two bits, then four, and so on. Because the chunk widths grow exponentially, the total number of levels needed to cover a u-bit universe is only O(log u). Each node also stores the minimum and maximum key in its subtree, so when a search path runs into an empty child the predecessor or successor can be read from the nearest non-empty sibling.",
        invariants: [
            "A node at depth d covers every key sharing its consumed prefix.",
            "A node's min and max are the extremes of the present leaves below it.",
            "The path for a key is unique: one chunk is consumed per level.",
        ],
        correctness:
            "Descent by chunks reconstructs the key bit by bit, so a leaf is reached exactly when all 7 bits are consumed, and membership is the leaf's presence flag. For predecessor, if the exact child yields an answer it is the largest key not exceeding the query in that subtree; otherwise every key in the exact child's range is either absent or too large, and the nearest non-empty sibling on the left holds keys strictly smaller than the query, whose maximum is the best candidate. The successor argument is symmetric.",
        complexityRationale:
            "The universe has 7 bits split into chunks 1 + 2 + 4, so a lookup visits at most 3 internal levels plus a leaf. More generally, exponential chunk widths give O(log u) height. Predecessor and successor add a scan of at most one node's children per level. Each stored key occupies one path of O(log u) nodes.",
        uses: [
            "Integer predecessor queries in routing tables",
            "IP address lookup in packet classifiers",
            "Ordered sets over a bounded universe",
        ],
        references: [
            "A. Andersson, Faster Searching in Tries and Quadtrees – An Analysis of Level Compression, ESA 1999",
            "P. van Emde Boas, R. Kaas, E. Zijlstra, Design and Implementation of an Efficient Priority Queue, Mathematical Systems Theory, 1977",
        ],
        workedExample:
            "Insert 1, 2, 3, 10, 11, 100, 101. For key 5 = 0000101 the root chunk is 0, then 00, then 0101. The last chunk is empty, so the predecessor looks at the previous non-empty sibling, the leaf 3, and returns 3; the successor finds 10. Querying 10 descends the full path and finds a present leaf.",
    },
    id: "exponential-tree",
    name: "Exponential Tree",
    category: "data-structures",
    complexity: { time: "O(log u) levels", space: "O(n log u)" },
    defaultInput: {
        insert: [1, 2, 3, 10, 11, 100, 101],
        remove: [10, 11],
        queries: [0, 5, 10, 50, 127],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty exponential tree over the u-bit universe",
        "at depth d, read the next chunk of 2^d bits",
        "descend into the child indexed by that chunk",
        "after 1+2+4 = 7 bits, the leaf records presence",
        "insert: create missing children along the path",
        "predecessor: descend; if empty, take the previous sibling's maximum",
        "successor: descend; if empty, take the next sibling's minimum",
        "delete: clear the leaf and prune empty nodes",
        "done: report membership, predecessor, and successor",
    ],
};

export default module;
