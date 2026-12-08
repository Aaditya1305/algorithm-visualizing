/**
 * minimum-labeling-spanning-tree.ts – Minimum Labeling Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In the minimum labeling spanning tree (MLST) problem every edge carries a
 * label (a color, a vendor, a frequency band) and the cost of a spanning tree
 * is the number of *distinct labels* it uses, not the sum of edge weights.
 *
 * The objective is NP-hard, so this module solves small instances exactly by
 * enumerating label subsets in increasing size:
 *
 *   for k = 1, 2, 3, …
 *     for every subset S of k labels
 *       keep only edges whose label is in S
 *       if those edges connect every vertex, S is optimal – stop
 *
 * The first connected subset has the smallest possible label count, because
 * every smaller subset was already tested and failed. A BFS inside the
 * subgraph also produces the actual spanning tree.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^L · (V + E)) for L distinct labels
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges allowed by the current subset are GREEN (sorted).
 *   - Vertices reached by the BFS are BLUE (visited).
 *   - The chosen spanning tree is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal for small graphs, exponential in the number of labels.
 *   - A different objective from weight-MST: the lightest tree may use many
 *     labels and lose to a heavier tree with fewer labels.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The minimum labeling spanning tree generator.
 *
 * @param input `{ vertices, edges }` where each edge is `[u, v, label]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, string]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, string]> = task.edges ?? [
        ["A", "B", "red"],
        ["B", "C", "blue"],
        ["A", "C", "green"],
        ["C", "D", "red"],
        ["D", "E", "gold"],
        ["B", "D", "green"],
        ["C", "E", "blue"],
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
    const edges: VisualEdge[] = edgeList.map(([u, v, label], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label,
        state: "idle",
        directed: false,
    }));
    const nodeById = new Map(nodes.map((n) => [n.id, n]));

    const labels = [...new Set(edgeList.map(([, , label]) => label))].sort();

    let step = 0;
    let subsetsTested = 0;
    let bestLabels: string[] = [];
    let bestTree: number[] = [];

    const frame = (
        description: string,
        line: number,
        allowed: Set<string>,
        visited: Set<string>,
        tree: number[],
        extra: Record<string, number | string | string[]> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = visited.has(node.label) ? "visited" : "unvisited";
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            if (!edge) {
                continue;
            }
            const label = edgeList[i]?.[2] ?? "";
            edge.state = tree.includes(i)
                ? "path"
                : allowed.has(label)
                  ? "sorted"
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
                tested: subsetsTested,
                labelCount: bestLabels.length === 0 ? -1 : bestLabels.length,
                labels: bestLabels,
                treeEdges: bestTree,
                ...extra,
            },
        };
    };

    yield frame(
        `Minimum labeling spanning tree on ${vertices.length} vertices with labels ${labels.join(", ")}.`,
        0,
        new Set<string>(),
        new Set<string>(),
        [],
    );

    outer: for (let k = 1; k <= labels.length; k += 1) {
        yield frame(
            `Try subsets with exactly ${k} label(s) – smaller subsets are already ruled out.`,
            1,
            new Set<string>(),
            new Set<string>(),
            [],
        );

        for (let mask = 1; mask < 1 << labels.length; mask += 1) {
            let bits = 0;
            for (let i = 0; i < labels.length; i += 1) {
                if (mask & (1 << i)) {
                    bits += 1;
                }
            }
            if (bits !== k) {
                continue;
            }

            subsetsTested += 1;
            const allowed = new Set(labels.filter((_, i) => mask & (1 << i)));
            const allowedEdges = edgeList
                .map(([, , label], index) => ({ label, index }))
                .filter(({ label }) => allowed.has(label))
                .map(({ index }) => index);

            yield frame(
                `Subset {${[...allowed].join(", ")}} – ${allowedEdges.length} usable edge(s).`,
                2,
                allowed,
                new Set<string>(),
                [],
            );

            // BFS through the allowed subgraph.
            const adjacency = new Map<string, Array<[string, number]>>();
            for (const index of allowedEdges) {
                const [u, v] = edgeList[index] ?? [];
                if (!u || !v) {
                    continue;
                }
                const uList = adjacency.get(u) ?? [];
                uList.push([v, index]);
                adjacency.set(u, uList);
                const vList = adjacency.get(v) ?? [];
                vList.push([u, index]);
                adjacency.set(v, vList);
            }

            const start = vertices[0];
            const visited = new Set<string>();
            const tree: number[] = [];
            if (start !== undefined) {
                visited.add(start);
                const queue = [start];
                while (queue.length > 0) {
                    const u = queue.shift() as string;
                    for (const [v, edgeIndex] of adjacency.get(u) ?? []) {
                        if (!visited.has(v)) {
                            visited.add(v);
                            tree.push(edgeIndex);
                            queue.push(v);
                        }
                    }
                }
            }
            const connected = visited.size === vertices.length;

            yield frame(
                connected
                    ? `BFS reaches all ${vertices.length} vertices with this subset.`
                    : `BFS reaches ${visited.size}/${vertices.length} vertices – subset rejected.`,
                3,
                allowed,
                visited,
                [],
            );

            if (connected) {
                yield frame(
                    `The subset {${[...allowed].join(", ")}} connects the graph, so ${k} label(s) is optimal.`,
                    4,
                    allowed,
                    visited,
                    tree,
                );
                bestLabels = [...allowed];
                bestTree = tree;
                yield frame(
                    `Record the spanning tree: edges ${tree
                        .map((i) => `${edgeList[i]?.[0]}–${edgeList[i]?.[1]}`)
                        .join(", ")}.`,
                    5,
                    allowed,
                    visited,
                    tree,
                );
                break outer;
            }
        }
    }

    yield frame(
        bestLabels.length > 0
            ? `Done: optimal labeling uses ${bestLabels.length} label(s) {${bestLabels.join(", ")}} after ${subsetsTested} subset(s).`
            : `Done: no spanning tree exists – the graph is disconnected after ${subsetsTested} subset(s).`,
        6,
        new Set(bestLabels),
        bestLabels.length > 0 ? new Set(vertices) : new Set<string>(),
        bestTree,
    );
}

/** The minimum labeling spanning tree module, registered with the engine. */
const module: AlgorithmModule = {
    id: "minimum-labeling-spanning-tree",
    name: "Minimum Labeling Spanning Tree",
    category: "mst",
    complexity: { time: "O(2^L · (V + E))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", "red"],
            ["B", "C", "blue"],
            ["A", "C", "green"],
            ["C", "D", "red"],
            ["D", "E", "gold"],
            ["B", "D", "green"],
            ["C", "E", "blue"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "collect the distinct edge labels; best ← none",
        "for k ← 1 to number of labels",
        "  for each subset S of labels with |S| = k",
        "    build the subgraph of edges whose label is in S",
        "    if the subgraph connects all vertices",
        "      record S and its BFS spanning tree; stop",
        "done: return the spanning tree with the fewest labels",
    ],
    education: {
        intuition:
            "When edges are grouped by label, a spanning tree's cost is how many groups it touches. Testing label subsets in increasing size is a complete search: the first subset whose edges connect the graph proves that no smaller subset can, so its size is the optimum. A breadth-first search inside that subset then extracts the tree.",
        invariants: [
            "Every subset tested earlier had fewer labels and failed to connect the graph.",
            "The BFS tree uses only edges whose labels are in the current subset.",
            "The first connected subset is optimal because the subsets are tested by increasing size.",
        ],
        correctness:
            "Suppose a spanning tree with k labels existed. Its label set is a subset of size k that connects the graph, so the enumeration would have found a connected subset no later than that one. Conversely any connected subset contains a spanning tree, so the first connected subset yields a valid tree with exactly k labels. Therefore k is minimal.",
        complexityRationale:
            "There are 2^L label subsets for L distinct labels, and each connectivity check scans V vertices and E edges, giving O(2^L · (V + E)). The graph, label set, and BFS state need O(V + E) space.",
        uses: [
            "Network design where each vendor or technology has a fixed cost",
            "Wireless frequency assignment and spectrum licensing",
            "Clustering and feature selection with grouped resources",
        ],
        references: [
            "Chang and Leu, The minimum labeling spanning trees (1997)",
            "Krumke and Wirth, On the minimum label spanning tree problem (1998)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, spanning trees",
        ],
        workedExample:
            "Labels red, blue, green, gold. Single-label subsets fail: red leaves E isolated, blue leaves A and D isolated, green leaves E isolated, gold leaves everyone but D and E isolated. The subset {red, blue} connects A-B-C-E through blue and C-D through red, so the optimum is 2 labels.",
    },
};

export default module;
