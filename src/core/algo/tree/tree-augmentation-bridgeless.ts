/**
 * tree-augmentation-bridgeless.ts – Minimum Bridgeless Augmentation of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Adding edges to a tree until every tree edge lies on a cycle is the
 * 2-edge-connectivity augmentation problem. For a tree with L leaves the
 * minimum is exactly ceil(L / 2). Listing the leaves in DFS order and pairing
 * leaf i with leaf i + ceil(L/2) achieves that bound; when L is odd the last
 * pair shares an endpoint with an earlier one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + L^2) for the leaf paths
 *   Space: O(V + L)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree edges are gray, the path between the current pair is cyan.
 *   - Each newly added edge is green and stays visible afterwards.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
}

const DEFAULT_PARENT: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
    H: "B",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeTask | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = task.ids ?? DEFAULT_IDS;

    const nodes = makeTreeNodes(parentMap, ids);
    const treeEdges = makeTreeEdges(parentMap, ids);
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [child, parent] of parentMap) {
        if (!parent || !adjacency.has(child) || !adjacency.has(parent)) continue;
        adjacency.get(child)?.push(parent);
        adjacency.get(parent)?.push(child);
    }
    for (const list of adjacency.values()) list.sort();

    let step = 0;
    const added: Array<[string, string]> = [];
    const addedVisual: VisualEdge[] = [];
    let pathEdges = new Set<string>();

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState>,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, state: states[String(n.value)] ?? "idle" })),
        edges: [
            ...treeEdges.map((e) => {
                const key = `${e.sourceId.replace("node-", "")}-${e.targetId.replace("node-", "")}`;
                const reverse = `${e.targetId.replace("node-", "")}-${e.sourceId.replace("node-", "")}`;
                return { ...e, state: pathEdges.has(key) || pathEdges.has(reverse) ? "path" as EntityState : "idle" as EntityState };
            }),
            ...addedVisual.map((e) => ({ ...e })),
        ],
        description,
        codeLineNumber: line,
        layout: "tree",
        meta: {
            leafCount: 0,
            addedCount: added.length,
            addedEdges: added.map(([a, b]) => `${a}-${b}`),
            ...meta,
        },
    });

    if (ids.length === 0) {
        yield snap("Empty tree – nothing to augment.", 0, {}, { leafCount: 0 });
        return;
    }

    // DFS preorder, then leaves in that order.
    const preorder: string[] = [];
    const seen = new Set<string>();
    const stack = [ids[0] as string];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        if (seen.has(u)) continue;
        seen.add(u);
        preorder.push(u);
        const children = (adjacency.get(u) ?? []).filter((v) => !seen.has(v)).sort();
        for (let i = children.length - 1; i >= 0; i -= 1) stack.push(children[i] as string);
    }
    const leaves = preorder.filter((v) => (adjacency.get(v) ?? []).length === 1);
    const L = leaves.length;
    const needed = Math.ceil(L / 2);

    yield snap(
        "Root the tree and prepare to pair leaves.",
        0,
        Object.fromEntries(ids.map((id) => [id, "unvisited" as EntityState])),
        { leafCount: L },
    );
    step += 1;
    yield snap(
        `${L} leaves in DFS order: ${leaves.join(", ")}; at least ceil(${L}/2) = ${needed} edges are needed.`,
        1,
        Object.fromEntries(leaves.map((id) => [id, "highlight" as EntityState])),
        { leafCount: L, needed },
    );
    step += 1;

    const pathBetween = (a: string, b: string): string[] => {
        const parent = new Map<string, string | null>([[a, null]]);
        const queue = [a];
        while (queue.length > 0) {
            const u = queue.shift() as string;
            if (u === b) break;
            for (const v of adjacency.get(u) ?? []) {
                if (!parent.has(v)) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        const path: string[] = [];
        let cursor: string | null = b;
        while (cursor !== null) {
            path.push(cursor);
            cursor = parent.get(cursor) ?? null;
        }
        return path.reverse();
    };

    for (let i = 0; i < needed; i += 1) {
        const a = leaves[i] as string;
        const b = leaves[(i + needed) % L] as string;
        if (a === b) continue;
        const path = pathBetween(a, b);
        pathEdges = new Set<string>();
        for (let j = 0; j + 1 < path.length; j += 1) {
            pathEdges.add(`${path[j]}-${path[j + 1]}`);
            pathEdges.add(`${path[j + 1]}-${path[j]}`);
        }
        added.push([a, b]);
        addedVisual.push({
            id: `aug-${a}-${b}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: "added",
            state: "sorted",
            directed: false,
        });
        const oddLast = L % 2 === 1 && i === needed - 1;
        yield snap(
            oddLast
                ? `Odd leaf count: connect the leftover leaf ${a} to ${b}, sharing an endpoint with an earlier edge.`
                : `Connect leaf ${a} with leaf ${b}; the tree path between them becomes a cycle.`,
            oddLast ? 4 : 2,
            Object.fromEntries(
                ids.map((id) => [
                    id,
                    path.includes(id) ? "path" : leaves.includes(id) ? "highlight" : "unvisited",
                ]),
            ),
            { leafCount: L, needed, edge: `${a}-${b}` },
        );
        step += 1;

        if (i === 0) {
            yield snap(
                `The added edge ${a}-${b} closes the cycle ${path.join(" → ")} → ${a}, covering those tree edges.`,
                3,
                Object.fromEntries(
                    ids.map((id) => [id, path.includes(id) ? "path" : "unvisited" as EntityState]),
                ),
                { leafCount: L, needed },
            );
            step += 1;
        }
    }

    pathEdges = new Set<string>();
    yield snap(
        `Augmentation complete with ${added.length} added edge(s); every tree edge now lies on a cycle.`,
        5,
        Object.fromEntries(
            ids.map((id) => [id, leaves.includes(id) ? "sorted" : "visited" as EntityState]),
        ),
        { leafCount: L, needed, addedEdges: added.map(([a, b]) => `${a}-${b}`) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the leaves as the fragile ends of the tree. One new edge can protect the paths between two leaves, and pairing leaves in DFS order spreads the protection so that no edge is left as a bridge.",
        invariants: [
            "Every added edge joins two leaves.",
            "A tree edge is on a cycle exactly when some added edge crosses its cut.",
            "The number of added edges is ceil(L/2), which is optimal.",
        ],
        correctness:
            "Each added edge creates one cycle consisting of the edge plus the tree path between its endpoints, so all tree edges on that path stop being bridges. With leaves ordered by a DFS, every subtree corresponds to a contiguous block of leaves; pairing each leaf with the one half the list away guarantees that every proper block has a pair leaving it. Hence every tree edge is crossed by some added edge and lies on a cycle. A single added edge can cover at most two leaves, and each leaf must be touched to protect its incident edge, so ceil(L/2) edges are necessary and the construction is optimal.",
        complexityRationale:
            "The DFS lists every vertex once. There are O(L) added edges and each path search is O(V), giving O(V + L^2) ⊆ O(V^2) time. The adjacency, leaf list, and added edges use O(V + L) space.",
        uses: [
            "Designing fault-tolerant networks from a tree backbone",
            "Making a spanning tree 2-edge-connected with the fewest links",
            "Planning redundancy in pipelines and distribution grids",
        ],
        references: [
            "Eswaran and Tarjan, Augmentation problems, SIAM Journal on Computing, 1976",
            "Khuller and Raghavachari, Improved approximation algorithms for uniform connectivity problems",
        ],
        workedExample:
            "A star with 5 leaves needs ceil(5/2) = 3 edges. Pairing leaves around the list gives 0-3, 1-4, 2-0; every spoke lies on one of the resulting cycles.",
    },

    id: "tree-augmentation-bridgeless",
    name: "Tree Bridgeless Augmentation",
    category: "tree",
    complexity: { time: "O(V + L^2)", space: "O(V + L)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree and collect leaves in DFS order",
        "let L be the number of leaves; ceil(L/2) edges are necessary",
        "for i = 0 to ceil(L/2)-1, connect leaf i with leaf i+ceil(L/2)",
        "each added edge closes a cycle through the tree path between its ends",
        "when L is odd, the last pair shares an endpoint",
        "return the added edges; every tree edge now lies on a cycle",
    ],
};

export default module;
