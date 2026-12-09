/**
 * minimum-routing-cost-spanning-tree.ts – Minimum Routing Cost Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The minimum routing cost spanning tree (MRCT), also called the optimum
 * communication spanning tree, is the spanning tree that minimizes the total
 * tree distance over all vertex pairs:
 *
 *   cost(T) = Σ_{u < v} dist_T(u, v)
 *
 * This is a different objective from the minimum spanning tree. A long, thin
 * MST can have terrible pairwise distances, while a slightly heavier star can
 * route traffic much better. The problem is NP-hard in general, so this module
 * solves small graphs exactly by enumerating every spanning tree:
 *
 *   for every subset of n-1 edges that forms a tree
 *     compute all-pairs distances inside the tree
 *     sum them and keep the smallest total
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(E, n-1) · n²) for the enumeration
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate tree is YELLOW (comparing).
 *   - The best tree found so far is CYAN (path).
 *   - Vertices touched by the distance computation are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Minimizes average pairwise distance, not total edge weight.
 *   - The optimal tree is often a star or a "light" hub tree, not the MST.
 *   - Exact enumeration is exponential, suitable for teaching and tiny graphs.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The minimum routing cost spanning tree generator.
 *
 * @param input `{ vertices, edges }` – an undirected weighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 1],
        ["C", "D", 1],
        ["D", "E", 1],
        ["E", "F", 1],
        ["A", "C", 2],
        ["C", "E", 2],
        ["B", "D", 2],
    ];

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const edges: VisualEdge[] = edgeList.map(([u, v, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let bestCost = Infinity;
    let bestTree: number[] = [];
    let treesChecked = 0;

    const frame = (
        description: string,
        line: number,
        candidate: number[],
        visited: Set<string>,
        extra: Record<string, number | number[]> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = visited.has(node.label) ? "visited" : "unvisited";
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            if (!edge) {
                continue;
            }
            edge.state = bestTree.includes(i)
                ? "path"
                : candidate.includes(i)
                  ? "comparing"
                  : "idle";
        }
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                bestCost: Number.isFinite(bestCost) ? bestCost : -1,
                treesChecked,
                bestTree,
                ...extra,
            },
        };
    };

    yield frame(
        `Minimum routing cost spanning tree – minimizing the sum of pairwise tree distances.`,
        0,
        [],
        new Set<string>(),
    );

    const n = vertices.length;
    const m = edgeList.length;

    for (let mask = 0; mask < 1 << m; mask += 1) {
        let bits = 0;
        for (let i = 0; i < m; i += 1) {
            if (mask & (1 << i)) {
                bits += 1;
            }
        }
        if (bits !== n - 1) {
            continue;
        }

        const candidate: number[] = [];
        for (let i = 0; i < m; i += 1) {
            if (mask & (1 << i)) {
                candidate.push(i);
            }
        }

        yield frame(
            `Edge subset ${candidate.map((i) => `${edgeList[i]?.[0]}–${edgeList[i]?.[1]}`).join(", ")}.`,
            1,
            candidate,
            new Set<string>(),
        );

        // A spanning tree: n-1 edges with no cycle (then necessarily connected).
        const parent = new Map<string, string>();
        const find = (x: string): string => {
            if (!parent.has(x)) {
                parent.set(x, x);
            }
            const root = parent.get(x) as string;
            if (root === x) {
                return root;
            }
            const resolved = find(root);
            parent.set(x, resolved);
            return resolved;
        };
        let isTree = true;
        for (const index of candidate) {
            const [u, v] = edgeList[index] ?? [];
            if (!u || !v) {
                isTree = false;
                break;
            }
            if (find(u) === find(v)) {
                isTree = false;
                break;
            }
            parent.set(find(u), find(v));
        }
        if (!isTree) {
            continue;
        }
        treesChecked += 1;

        yield frame(
            `The subset is a spanning tree – computing all-pairs distances.`,
            2,
            candidate,
            new Set(vertices),
        );

        // All-pairs distances inside the tree.
        const adjacency = new Map<string, Array<[string, number]>>();
        for (const index of candidate) {
            const [u, v, weight] = edgeList[index] ?? [];
            if (!u || !v) {
                continue;
            }
            const uList = adjacency.get(u) ?? [];
            uList.push([v, weight ?? 0]);
            adjacency.set(u, uList);
            const vList = adjacency.get(v) ?? [];
            vList.push([u, weight ?? 0]);
            adjacency.set(v, vList);
        }
        const pairDistances = new Map<string, number>();
        for (const source of vertices) {
            const dist = new Map<string, number>([[source, 0]]);
            const stack = [source];
            while (stack.length > 0) {
                const u = stack.pop() as string;
                for (const [v, weight] of adjacency.get(u) ?? []) {
                    if (!dist.has(v)) {
                        dist.set(v, (dist.get(u) ?? 0) + weight);
                        stack.push(v);
                    }
                }
            }
            for (const target of vertices) {
                if (source < target) {
                    pairDistances.set(`${source}|${target}`, dist.get(target) ?? 0);
                }
            }
        }

        yield frame(
            `All-pairs distances computed for ${pairDistances.size} vertex pairs.`,
            3,
            candidate,
            new Set(vertices),
        );

        let cost = 0;
        for (const distance of pairDistances.values()) {
            cost += distance;
        }

        yield frame(`Routing cost of this tree is ${cost}.`, 4, candidate, new Set(vertices), {
            cost,
        });

        if (cost < bestCost) {
            bestCost = cost;
            bestTree = candidate;
            yield frame(`New best routing cost: ${cost}.`, 5, candidate, new Set(vertices), {
                cost,
            });
        }
    }

    yield frame(
        Number.isFinite(bestCost)
            ? `Done: minimum routing cost ${bestCost} over ${treesChecked} spanning tree(s).`
            : `Done: no spanning tree exists.`,
        6,
        bestTree,
        new Set(vertices),
    );
}

/** The minimum routing cost spanning tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-routing-cost-spanning-tree",
    name: "Minimum Routing Cost Spanning Tree",
    category: "mst",
    complexity: { time: "O(C(E, V-1) · V²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "D", 1],
            ["D", "E", 1],
            ["E", "F", 1],
            ["A", "C", 2],
            ["C", "E", 2],
            ["B", "D", 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← ∞; consider every subset of V-1 edges",
        "for each subset T of exactly V-1 edges",
        "  if T is connected and acyclic (a spanning tree)",
        "    compute all-pairs distances inside T",
        "    cost ← sum over vertex pairs of distance",
        "    if cost < best: best ← cost; bestTree ← T",
        "done: return the minimum routing cost spanning tree",
    ],
    education: {
        intuition:
            "A spanning tree is a routing network: traffic between two vertices follows the unique tree path. The routing cost adds up every pair's path length, so a tree with one short edge and one very long edge can lose badly even if its total edge weight is small. Enumerating all spanning trees and scoring them exactly shows how different this optimum can be from the MST.",
        invariants: [
            "Every candidate has exactly V-1 edges and no cycle, so it spans the graph.",
            "Tree distances are unique path lengths, computed by a simple traversal.",
            "The best cost only decreases as more trees are examined.",
        ],
        correctness:
            "Every spanning tree is a subset of V-1 edges without a cycle, so the enumeration visits all of them exactly once. For each candidate the all-pairs distances are computed on the actual tree, and the routing cost is their sum. Keeping the minimum over a complete enumeration therefore returns the true optimum.",
        complexityRationale:
            "There are C(E, V-1) edge subsets. Each tree check is near-linear with union-find, and each accepted tree needs V traversals of O(V) for all-pairs distances, so the total is O(C(E, V-1) · V²). Graph and tree state use O(V + E) space.",
        uses: [
            "Designing communication and distribution networks with many messages",
            "Facility layout where average travel distance matters",
            "Teaching why MST is not the right model for every network",
        ],
        references: [
            "Hu, Optimum communication spanning trees (1974)",
            "Wong, Design of a minimum cost communication network (1980)",
            "Garey and Johnson, Computers and Intractability, minimum routing cost tree",
        ],
        workedExample:
            "A 5-vertex path with unit edges has pair distances 1,1,1,1,2,2,2,3,3,4 summing to 20. A star with unit edges has every pair at distance 2, summing to 2·10 = 20 as well. With a sixth vertex the path grows to 35 while the star only grows to 30, so the star becomes the better routing tree even though both are spanning trees.",
    },
};

export default module;
