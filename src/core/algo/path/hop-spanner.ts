/**
 * hop-spanner.ts – Hop Spanner (sparse subgraph preserving hop distances)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hop spanner keeps a small subset of edges while guaranteeing that every
 * pair of vertices stays reachable within a bounded number of extra hops.
 * Pick a maximal set of centers that are pairwise more than k hops apart.
 * Maximality means every vertex is within k hops of some center. For each
 * center run a BFS over the original graph and keep the BFS tree edges.
 *
 * For any u and v, the spanner path goes u → center(u) (at most k hops),
 * then follows the BFS tree of center(u) to v (at most k + dist(u, v) hops),
 * so dist_H(u, v) ≤ dist_G(u, v) + 2k. That is an additive stretch bound with
 * multiplicative factor one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|centers| · (V + E)) for the BFS runs
 *   Space: O(V + E) for distances, parents, and the spanner
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Centers are PURPLE (pivot).
 *   - BFS tree edges just added are YELLOW (comparing).
 *   - Spanner edges are GREEN (sorted); unused edges stay gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - H is a subgraph of G.
 *   - Every vertex is within k hops of a center.
 *   - For every pair, dist_H ≤ dist_G + 2k.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; radius?: number } | null) ?? {};
    const graph: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C", "E"],
        C: ["B", "F"],
        D: ["A", "E", "G"],
        E: ["B", "D", "F", "H"],
        F: ["C", "E", "I"],
        G: ["D", "H"],
        H: ["E", "G", "I"],
        I: ["F", "H"],
    };
    const radius = Math.max(1, Math.min(typeof task.radius === "number" ? task.radius : 2, 5));

    const vertices = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])];
    const nodes = makeGraphNodes(vertices);

    const canonical = (u: string, v: string): string => (u < v ? `${u}|${v}` : `${v}|${u}`);
    const original: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const v of neighbors) {
            const key = canonical(u, v);
            if (!seen.has(key)) {
                seen.add(key);
                original.push([u, v]);
            }
        }
    }
    const edges: VisualEdge[] = original.map(([u, v], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const bfs = (source: string): Map<string, string | null> => {
        const parent = new Map<string, string | null>();
        parent.set(source, null);
        const queue: string[] = [source];
        while (queue.length > 0) {
            const u = queue.shift();
            if (u === undefined) {
                continue;
            }
            for (const v of graph[u] ?? []) {
                if (!parent.has(v)) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        return parent;
    };

    const distances = (source: string): Map<string, number> => {
        const dist = new Map<string, number>([[source, 0]]);
        const queue: string[] = [source];
        while (queue.length > 0) {
            const u = queue.shift();
            if (u === undefined) {
                continue;
            }
            for (const v of graph[u] ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        return dist;
    };

    const spanner = new Set<string>();
    const centers: string[] = [];
    const nearest = new Map<string, number>(vertices.map((vertex) => [vertex, Infinity]));
    let step = 0;
    let currentTree: string[] = [];

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = (centers.includes(node.id.replace("node-", "")) ? "pivot" : "unvisited") as EntityState;
        }
        for (const edge of edges) {
            const key = canonical(
                edge.sourceId.replace("node-", ""),
                edge.targetId.replace("node-", ""),
            );
            edge.state = spanner.has(key)
                ? "sorted"
                : currentTree.includes(key)
                  ? "comparing"
                  : "idle";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                radius,
                centers: centers.length,
                spannerEdges: spanner.size,
                originalEdges: original.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield render(
        `Unweighted graph with ${vertices.length} vertices and ${original.length} edges – build a hop spanner with radius k = ${radius}.`,
        0,
    );

    for (const vertex of vertices) {
        if ((nearest.get(vertex) ?? Infinity) > radius) {
            centers.push(vertex);
            const dist = distances(vertex);
            for (const [other, value] of dist) {
                nearest.set(other, Math.min(nearest.get(other) ?? Infinity, value));
            }
            yield render(
                `${vertex} is more than ${radius} hops from every center – make it a center.`,
                1,
                { newCenter: vertex },
            );
        }
    }

    for (const center of centers) {
        currentTree = [];
        yield render(`Run a BFS from center ${center} over the original graph.`, 2);
        const parent = bfs(center);
        for (const [vertex, from] of parent) {
            if (from !== null) {
                currentTree.push(canonical(from, vertex));
            }
        }
        for (const key of currentTree) {
            spanner.add(key);
        }
        yield render(
            `Keep the ${currentTree.length} BFS tree edges of ${center} in the spanner.`,
            3,
            { treeEdges: currentTree.length },
        );
    }
    currentTree = [];

    yield render(
        `Deduplicated ${original.length} original edges to ${spanner.size} spanner edges.`,
        4,
    );
    yield render(
        `Maximality: every vertex is within ${radius} hops of some center because no vertex could be added.`,
        5,
    );
    yield render(
        `Stretch guarantee: dist_H(u, v) ≤ dist_G(u, v) + 2·${radius} for every pair.`,
        6,
    );
    yield render(
        `Done: hop spanner with ${spanner.size} of ${original.length} edges and additive stretch ${2 * radius}.`,
        7,
        { additiveStretch: 2 * radius },
    );
}

/** The Hop Spanner module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hop spanner trades a few edges for a guarantee on how many extra hops any route needs. Choose centers spread more than k apart; because the set is maximal, everything is close to a center. Adding a BFS tree from each center gives short routes: walk to your center, then let its tree carry you to the destination.",
        invariants: [
            "H is a subgraph of G.",
            "Every vertex is within k hops of at least one center.",
            "Each center's BFS tree is fully contained in H.",
        ],
        correctness:
            "For any u and v, let c be a center within k hops of u. The BFS tree of c contains a path from c to v of length exactly dist_G(c, v), which is at most dist_G(c, u) + dist_G(u, v) ≤ k + dist_G(u, v). Prepending the at most k hops from u to c gives a walk in H of length at most dist_G(u, v) + 2k. Removing repeated vertices only shortens it, so the hop distance in H obeys the same bound.",
        complexityRationale:
            "Center selection and tree construction each run one BFS per center, and BFS is O(V + E). The number of centers is at most V, so the total is O(V(V + E)) in the worst case and usually far less. Distances, parents, and the edge set use O(V + E) space.",
        uses: [
            "Routing overlays that bound the number of forwarding hops",
            "Sparse graph sketches for distance estimation",
            "Pruning search spaces while preserving near-shortest routes",
        ],
        references: [
            "M. Thorup and U. Zwick, Approximate Distance Oracles for Sparse Graphs, STOC 2001",
            "C. Gavoille et al., Rounding shortest paths: unweighted spanners, ESA 2004",
        ],
        workedExample:
            "On a 3×3 grid with k = 2, a corner becomes a center, then a vertex more than two hops away becomes another. Every cell is within two hops of a center. Any route in the grid can be replaced by at most two hops to a center, a tree path, and the destination, adding at most four hops overall.",
    },
    id: "hop-spanner",
    name: "Hop Spanner",
    category: "shortest-path",
    complexity: { time: "O(V·(V + E))", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C", "E"],
            C: ["B", "F"],
            D: ["A", "E", "G"],
            E: ["B", "D", "F", "H"],
            F: ["C", "E", "I"],
            G: ["D", "H"],
            H: ["E", "G", "I"],
            I: ["F", "H"],
        },
        radius: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the unweighted graph and the radius k",
        "pick centers greedily: v is a center if it is farther than k from all centers",
        "run a BFS from each center over the original graph",
        "keep the BFS tree edges in the spanner H",
        "deduplicate edges shared by several BFS trees",
        "every vertex lies within k hops of some center",
        "for u, v: u → center(u) → v is at most 2k + dist(u, v) hops",
        "done: H is a hop spanner with additive stretch 2k",
    ],
};

export default module;
