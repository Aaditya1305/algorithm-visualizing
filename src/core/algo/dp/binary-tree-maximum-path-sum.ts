/**
 * binary-tree-maximum-path-sum.ts – Maximum Path Sum in a Binary Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A path is any sequence of connected nodes; it may start and end anywhere and
 * may go up from a child through a parent into the other child. For each node
 * a post-order DP keeps one number:
 *
 *   gain(node) = value(node) + max(0, gain(left), gain(right))
 *
 * gain is the best sum of a downward path that starts at the node and descends
 * into at most one child. The best path whose highest node is this one is
 *
 *   through(node) = value(node) + max(0, gain(left)) + max(0, gain(right))
 *
 * because it may descend into both sides. The answer is the best through
 * value over all nodes. Children are finished before their parent, so every
 * read is a final value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the tree and the recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The node being processed is YELLOW (comparing).
 *   - Finished nodes are BLUE-grey (visited).
 *   - The nodes on the best path are GREEN (sorted) in the final frames.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A negative subtree is dropped because gain clamps at zero.
 *   - A single node is a valid path, so all-negative trees keep their maximum.
 *   - Every path has a unique highest node, so taking the best through value
 *     cannot miss it.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "../tree/tree-util";

/**
 * Build the tree structures from a level-order array (null marks a missing
 * child). Nodes whose parent is missing are ignored.
 */
function buildTree(raw: unknown[]): {
    ids: string[];
    parentMap: Map<string, string | null>;
    valueById: Map<string, number>;
    childrenById: Map<string, string[]>;
} {
    const ids: string[] = [];
    const parentMap = new Map<string, string | null>();
    const valueById = new Map<string, number>();
    const childrenById = new Map<string, string[]>();

    for (let index = 0; index < raw.length; index += 1) {
        const rawValue = raw[index];
        if (rawValue === null || rawValue === undefined) {
            continue;
        }
        const value = Number(rawValue);
        if (!Number.isFinite(value)) {
            continue;
        }
        const id = `n${index}`;
        if (index > 0) {
            const parentId = `n${Math.floor((index - 1) / 2)}`;
            if (!parentMap.has(parentId)) {
                continue;
            }
            parentMap.set(id, parentId);
            const siblings = childrenById.get(parentId) ?? [];
            siblings.push(id);
            childrenById.set(parentId, siblings);
        } else {
            parentMap.set(id, null);
            childrenById.set(id, []);
        }
        ids.push(id);
        valueById.set(id, value);
    }

    return { ids, parentMap, valueById, childrenById };
}

/**
 * The binary-tree-maximum-path-sum generator.
 *
 * @param input `{ tree }` – level-order values with null holes.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tree?: unknown[] } | null) ?? {};
    const raw = Array.isArray(task.tree) ? task.tree : [-10, 9, 20, null, null, 15, 7];
    const { ids, parentMap, valueById, childrenById } = buildTree(raw);

    const baseNodes = makeTreeNodes(parentMap, ids).map((node) => {
        const id = node.id.replace(/^node-/, "");
        const value = valueById.get(id) ?? 0;
        return { ...node, label: String(value), value };
    });
    const edges = makeTreeEdges(parentMap, ids);

    const root = ids.find((id) => parentMap.get(id) === null) ?? ids[0] ?? "";
    const gain = new Map<string, number>();
    const done = new Set<string>();
    const pathNodes = new Set<string>();
    let current: string | null = null;
    let best = Number.NEGATIVE_INFINITY;
    let bestNode: string | null = null;
    let step = 0;

    const makeFrame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: baseNodes.map((node) => {
            const id = node.id.replace(/^node-/, "");
            let state: EntityState = "unvisited";
            if (pathNodes.has(id)) {
                state = "sorted";
            } else if (id === current) {
                state = "comparing";
            } else if (done.has(id)) {
                state = "visited";
            }
            return {
                ...node,
                state,
                metadata: {
                    ...node.metadata,
                    value: valueById.get(id) ?? 0,
                    gain: gain.get(id) ?? 0,
                },
            };
        }),
        edges: edges.map((edge) => ({
            ...edge,
            state:
                current !== null &&
                (edge.sourceId === `node-${current}` || edge.targetId === `node-${current}`)
                    ? "active"
                    : "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            nodes: ids.length,
            best: Number.isFinite(best) ? best : 0,
            node: current ?? "",
            gain: current !== null ? (gain.get(current) ?? 0) : 0,
            ...extra,
        },
    });

    if (ids.length === 0) {
        yield makeFrame(0, "The level-order array has no nodes – there is no path.");
        yield makeFrame(5, "Answer: 0, the empty tree has no path.", { answer: 0 });
        return;
    }

    yield makeFrame(0, `Build a binary tree with ${ids.length} node(s) from the level-order array.`);

    function* dfs(id: string): Generator<VisualFrame, void, unknown> {
        current = id;
        yield makeFrame(1, `Visit ${id} (value ${valueById.get(id) ?? 0}) after its children.`);

        const children = childrenById.get(id) ?? [];
        let leftGain = 0;
        let rightGain = 0;
        for (let k = 0; k < children.length; k += 1) {
            const child = children[k] as string;
            yield* dfs(child);
            const branch = Math.max(0, gain.get(child) ?? 0);
            if (k === 0) {
                leftGain = branch;
            } else {
                rightGain = branch;
            }
        }

        current = id;
        yield makeFrame(
            2,
            `Best downward gains from ${id}: left ${leftGain}, right ${rightGain}.`,
            { leftGain, rightGain },
        );

        const nodeGain = (valueById.get(id) ?? 0) + Math.max(leftGain, rightGain);
        gain.set(id, nodeGain);
        done.add(id);
        yield makeFrame(
            3,
            `gain(${id}) = ${valueById.get(id) ?? 0} + max(${leftGain}, ${rightGain}) = ${nodeGain}.`,
            { nodeGain },
        );

        const through = (valueById.get(id) ?? 0) + leftGain + rightGain;
        if (through > best) {
            best = through;
            bestNode = id;
        }
        yield makeFrame(4, `A path through ${id} sums to ${through}; best so far ${best}.`, {
            through,
        });
    }

    yield* dfs(root);

    const mark = (id: string): void => {
        pathNodes.add(id);
        for (const child of childrenById.get(id) ?? []) {
            if ((gain.get(child) ?? 0) > 0) {
                mark(child);
            }
        }
    };
    if (bestNode !== null) {
        mark(bestNode);
    }

    current = null;
    yield makeFrame(5, `Answer: the maximum path sum is ${best}.`, { answer: best });
}

/** The binary-tree-maximum-path-sum module, registered with the engine. */
const module: AlgorithmModule = {
    id: "binary-tree-maximum-path-sum",
    name: "Binary Tree Maximum Path Sum",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { tree: [-10, 9, 20, null, null, 15, 7] },
    visualType: "tree",
    run,
    pseudocode: [
        "build the tree from the level-order array and set best <- -infinity",
        "visit nodes in post-order so every child is finished first",
        "leftGain <- max(0, gain(left)), rightGain <- max(0, gain(right))",
        "gain(node) <- value(node) + max(leftGain, rightGain)",
        "best <- max(best, value(node) + leftGain + rightGain)",
        "answer <- best, the maximum sum along any connected path",
    ],
    education: {
        intuition:
            "Any path in a tree has one highest node. Below that node the path can descend into the left child, the right child, or both, but never turn upward twice. So for each node it is enough to know the best downward gain of each child, clamp negative branches to zero, and combine them at the node.",
        invariants: [
            "gain(node) is the maximum sum of a downward path starting at node.",
            "through(node) equals value(node) plus the non-negative gains of both children.",
            "best holds the maximum through value over all nodes already finished.",
        ],
        correctness:
            "Every path has a unique node of minimum depth, its highest node. At that node the path uses a downward path in the left subtree, a downward path in the right subtree, or both, and each side is independent. gain stores the best one-sided option, and through combines the two sides, so the maximum over all nodes covers every path. Post-order guarantees children are final before the parent reads them, and clamping at zero is safe because a negative branch can only lower a sum and may be omitted.",
        complexityRationale:
            "Each node is visited once and does constant work plus a lookup per child, so the time is O(n). The node, edge, and gain tables each hold O(n) entries, and the recursion depth is at most the tree height, O(n) in the worst case.",
        uses: [
            "Finding the most profitable route in a hierarchy with signed weights",
            "Tree-structured segmentation where a region may span two branches",
            "A template for any tree DP that combines two child states",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, tree DP",
            "Skiena, S., The Algorithm Design Manual, Springer",
            "Kleinberg and Tardos, Algorithm Design, Pearson",
        ],
        workedExample:
            "For the tree -10 with children 9 and 20, and 20 with children 15 and 7: gain(15)=15, gain(7)=7, gain(20)=20+15=35, gain(9)=9, gain(-10)=-10+35=25. The through value at 20 is 15+20+7=42, the maximum, while the through value at -10 is 9+(-10)+35=34. The answer is 42.",
    },
};

export default module;
