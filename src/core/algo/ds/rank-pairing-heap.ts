/**
 * rank-pairing-heap.ts – Rank-Pairing Heap
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rank-pairing heap is a meldable heap in the Fibonacci-heap family. It keeps
 * a forest of heap-ordered half-trees plus a rank on every node. Linking two
 * roots of equal rank raises the winner's rank by one, so the forest behaves
 * like a lazy binomial heap: after extract-min only one root survives per rank.
 *
 * The "pairing" part is the relaxed rank rule: a node's rank only has to be at
 * least one more than the rank of any child, and at least two children of equal
 * rank force a further increase. Compared with a Fibonacci heap, this rule
 * needs no cascade of cuts, which makes the structure simpler to implement.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Insert / meld:  O(1)
 *   Extract-min:    O(log n) amortized
 *   Space:          O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every half-tree node is a circle labelled `key·r<rank>`.
 *   - Edges are parent → child links.
 *   - Roots of the root list carry no incoming edge.
 *   - Two roots being linked are YELLOW (comparing); the winner is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every parent key is ≤ every child key.
 *   - At most one root remains for each rank after consolidation.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface RPNode {
    id: string;
    key: number;
    rank: number;
    parent: RPNode | null;
    children: RPNode[];
}

interface RPTask {
    keys?: number[];
    extracts?: number;
}

function makeNode(key: number, seq: number): RPNode {
    return { id: `rp-${seq}`, key, rank: 0, parent: null, children: [] };
}

/** Attach the larger root under the smaller one and update its rank. */
function link(winner: RPNode, loser: RPNode): void {
    loser.parent = winner;
    winner.children.push(loser);
    winner.rank = Math.max(winner.rank, loser.rank + 1);
}

/** Collect a whole half-tree in preorder. */
function collect(root: RPNode, out: RPNode[]): void {
    out.push(root);
    for (const child of root.children) {
        collect(child, out);
    }
}

/**
 * The Rank-Pairing Heap generator.
 *
 * @param input `{ keys, extracts }` – keys to insert, then extract-min count.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RPTask | null) ?? {};
    const keys = task.keys ?? [5, 3, 8, 1, 9, 2, 7];
    const extracts = task.extracts ?? 3;

    let roots: RPNode[] = [];
    let seq = 0;
    let step = 0;
    const extracted: number[] = [];
    const frames: VisualFrame[] = [];

    const record = (
        description: string,
        codeLineNumber: number,
        rootsView: RPNode[],
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): void => {
        const nodes: RPNode[] = [];
        for (const root of rootsView) {
            collect(root, nodes);
        }
        const entities: VisualEntity[] = nodes.map((node) => ({
            id: node.id,
            type: "node",
            label: `${node.key}·r${node.rank}`,
            value: node.key,
            state: states.get(node.id) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: node.parent?.id ?? "root", rank: node.rank },
        }));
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
                metadata: { parentId: "root", rank: 0 },
            });
        }
        const edges: VisualEdge[] = nodes
            .filter((node) => node.parent !== null)
            .map((node) => ({
                id: `e-${node.parent?.id}-${node.id}`,
                sourceId: node.parent?.id ?? "",
                targetId: node.id,
                label: "",
                state: "idle",
                directed: true,
            }));
        const min = rootsView.length === 0
            ? null
            : rootsView.reduce((best, root) => (root.key < best ? root.key : best), rootsView[0]?.key ?? 0);
        const rankMax = nodes.reduce((best, node) => Math.max(best, node.rank), 0);

        // The whole visualizer is driven by this frame array.
        frames.push({
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                size: nodes.length,
                roots: rootsView.length,
                min,
                rankMax,
                ...extra,
            },
        });
        step += 1;
    };

    /** Consolidate the root list, recording every collision and link. */
    const consolidate = (rootList: RPNode[]): RPNode[] => {
        record("Consolidate: bucket every root by its rank.", 3, rootList);
        const pending = [...rootList];
        const buckets = new Map<number, RPNode>();
        while (pending.length > 0) {
            let current = pending.shift() as RPNode;
            for (;;) {
                const other = buckets.get(current.rank);
                if (!other) {
                    break;
                }
                const collideStates = new Map<string, EntityState>([
                    [current.id, "comparing"],
                    [other.id, "comparing"],
                ]);
                record(
                    `Two roots share rank ${current.rank} – link them.`,
                    4,
                    [...buckets.values(), current, ...pending],
                    collideStates,
                );

                buckets.delete(current.rank);
                const winner = current.key <= other.key ? current : other;
                const loser = winner === current ? other : current;
                const oldRank = winner.rank;
                link(winner, loser);
                const linkStates = new Map<string, EntityState>([
                    [winner.id, "sorted"],
                    [loser.id, "visited"],
                ]);
                const view = [...buckets.values(), winner, ...pending];
                record(`Link ${loser.key} under ${winner.key}.`, 5, view, linkStates);
                record(
                    `rank(${winner.key}) = max(${oldRank}, ${loser.rank} + 1) = ${winner.rank}.`,
                    6,
                    view,
                    linkStates,
                );
                current = winner;
            }
            buckets.set(current.rank, current);
        }
        const result = [...buckets.values()];
        record("Rebuild the root list from the rank buckets.", 7, result);
        return result;
    };

    record("Rank-pairing heap – empty root list of half-trees.", 0, roots);

    for (const key of keys) {
        const node = makeNode(key, seq);
        seq += 1;
        roots.push(node);
        record(`Insert ${key} as a singleton half-tree.`, 1, roots, new Map([[node.id, "active"]]));
    }

    for (let i = 0; i < extracts && roots.length > 0; i += 1) {
        let minIndex = 0;
        for (let j = 1; j < roots.length; j += 1) {
            const candidate = roots[j] as RPNode;
            const best = roots[minIndex] as RPNode;
            if (candidate.key < best.key || (candidate.key === best.key && candidate.id < best.id)) {
                minIndex = j;
            }
        }
        const min = roots[minIndex] as RPNode;
        record(
            `Extract the minimum ${min.key}; detach it and promote ${min.children.length} children.`,
            2,
            roots,
            new Map([[min.id, "pivot"]]),
        );
        roots.splice(minIndex, 1);
        const promoted = min.children;
        min.children = [];
        for (const child of promoted) {
            child.parent = null;
        }
        roots.push(...promoted);
        extracted.push(min.key);
        roots = consolidate(roots);
    }

    const remainingNodes: RPNode[] = [];
    for (const root of roots) {
        collect(root, remainingNodes);
    }
    const remaining = remainingNodes.map((node) => node.key).sort((a, b) => a - b);
    record(
        `Done – extracted [${extracted.join(", ")}], remaining [${remaining.join(", ")}].`,
        8,
        roots,
        new Map(),
        { extracted: [...extracted], remaining },
    );

    for (const frame of frames) {
        yield frame;
    }
}

/** The Rank-Pairing Heap module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A rank-pairing heap keeps a forest of heap-ordered trees and gives every node a rank. Linking two roots of the same rank is the whole balancing act: the larger root becomes a child of the smaller one and the winner's rank grows by one. After an extract-min the forest is consolidated so that at most one root remains per rank, which keeps the forest shallow.",
        invariants: [
            "Every parent key is no larger than every child key.",
            "A node's rank is at least one more than the rank of any child.",
            "After consolidation at most one root exists for each rank.",
        ],
        correctness:
            "Linking preserves heap order because the smaller root was already the minimum of its tree and is now the parent of the larger root. Extract-min removes a global minimum and promotes its children, each of which is the root of a heap-ordered subtree. Consolidation only links roots, so the surviving roots are heap ordered; with one root per rank the next minimum is among O(log n) candidates.",
        complexityRationale:
            "Insert is a single pointer splice, O(1). Consolidation links each root at most once per rank it climbs, and the rank rule bounds the maximum rank by O(log n), so extract-min does O(log n) links amortized. Every key is stored in exactly one node, giving O(n) space.",
        uses: [
            "Dijkstra's shortest paths with increase/decrease-key",
            "Event simulation priority queues",
            "Meldable priority queues in parallel algorithms",
        ],
        references: [
            "B. Haeupler, S. Sen, R. E. Tarjan, Rank-Pairing Heaps, SIAM Journal on Computing, 2011",
            "T. H. Cormen et al., Introduction to Algorithms, Chapter 19 (mergeable heaps)",
        ],
        workedExample:
            "Insert 5, 3, 8, 1, 9, 2, 7 as singletons of rank 0. Extract-min removes 1, promotes its children, then consolidation links roots rank by rank: two rank-0 roots become one rank-1 root, and so on, until one root survives per rank. The next minimum sits at the head of this forest.",
    },
    id: "rank-pairing-heap",
    name: "Rank-Pairing Heap",
    category: "data-structures",
    complexity: { time: "O(log n) extract-min amortized", space: "O(n)" },
    defaultInput: { keys: [5, 3, 8, 1, 9, 2, 7], extracts: 3 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with an empty root list of half-trees",
        "insert key: meld a singleton half-tree into the root list",
        "extract-min: detach the minimum root and promote its children",
        "consolidate: bucket every root by its rank",
        "while two roots share a rank r:",
        "  link them: attach the larger root under the smaller",
        "  rank(winner) ← max(rank(winner), rank(loser) + 1)",
        "rebuild the root list from the buckets",
        "done: at most one root per rank remains",
    ],
};

export default module;
