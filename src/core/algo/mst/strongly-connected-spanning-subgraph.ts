/**
 * strongly-connected-spanning-subgraph.ts – Strongly Connected Spanning Subgraph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A strongly connected spanning subgraph keeps every vertex reachable from
 * every other while discarding edges. Pick a root r. A breadth-first out-tree
 * from r makes r reach every vertex; a breadth-first in-tree from r over
 * reversed edges makes every vertex reach r. Their union is strongly connected:
 * u reaches r inside the in-tree, then r reaches v inside the out-tree.
 *
 * Each tree has n-1 edges, so the union has at most 2(n-1) edges. Since any
 * strongly connected spanning subgraph needs at least n edges (every vertex
 * needs an incoming and an outgoing edge), the union is a 2-approximation of
 * the minimum such subgraph.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) – two breadth-first searches plus verification
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Out-tree edges are GREEN (sorted).
 *   - In-tree edges are CYAN (path).
 *   - The vertex or edge being explored is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The union contains at most 2(n-1) edges and is strongly connected.
 *   - Every chosen edge exists in the input.
 *   - The approximation ratio is at most 2.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ScssTask {
    vertices?: string[];
    edges?: Array<[string, string]>;
}

/**
 * The strongly connected spanning subgraph generator.
 *
 * @param input `{ vertices, edges }` – a directed unweighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ScssTask | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["B", "C"],
        ["C", "D"],
        ["D", "E"],
        ["E", "A"],
        ["A", "C"],
        ["D", "B"],
    ];
    const root = vertices[0] ?? "A";

    const outAdj = new Map<string, Array<{ to: string; edge: number }>>();
    const inAdj = new Map<string, Array<{ to: string; edge: number }>>();
    for (const label of vertices) {
        outAdj.set(label, []);
        inAdj.set(label, []);
    }
    edgeList.forEach(([u, v], index) => {
        outAdj.get(u)?.push({ to: v, edge: index });
        inAdj.get(v)?.push({ to: u, edge: index });
    });

    const outTree = new Set<number>();
    const inTree = new Set<number>();
    const union = new Set<number>();
    const visited = new Set<string>();
    const current = { vertex: root, edge: -1, phase: "idle" as "idle" | "out" | "in" | "verify" };

    let step = 0;
    const snap = (message: string, line: number): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((label) => {
            const state: EntityState =
                label === current.vertex
                    ? "comparing"
                    : visited.has(label)
                      ? "visited"
                      : "unvisited";
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { root: label === root, phase: current.phase },
            };
        });
        const edges: VisualEdge[] = edgeList.map(([u, v], index) => {
            const state: EntityState =
                index === current.edge
                    ? "comparing"
                    : outTree.has(index) && inTree.has(index)
                      ? "path"
                      : outTree.has(index)
                        ? "sorted"
                        : inTree.has(index)
                          ? "path"
                          : "idle";
            return {
                id: `edge-${index}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state,
                directed: true,
            };
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                outTree: outTree.size,
                inTree: inTree.size,
                union: union.size,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Strongly connected spanning subgraph on ${vertices.length} vertices – root ${root}.`,
        0,
    );

    // Out-tree: root reaches everyone.
    current.phase = "out";
    visited.clear();
    visited.add(root);
    {
        const queue: string[] = [root];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] ?? root;
            for (const { to, edge } of outAdj.get(u) ?? []) {
                if (visited.has(to)) {
                    continue;
                }
                visited.add(to);
                outTree.add(edge);
                current.vertex = to;
                current.edge = edge;
                yield snap(`Out-BFS: ${u} → ${to} reaches a new vertex; keep edge ${edge}.`, 1);
                queue.push(to);
            }
        }
    }
    current.edge = -1;
    yield snap(
        `Out-tree recorded ${outTree.size} edge(s): ${root} can reach ${visited.size} vertex(es).`,
        2,
    );

    // In-tree: everyone reaches root, found by BFS on reversed edges.
    current.phase = "in";
    visited.clear();
    visited.add(root);
    {
        const queue: string[] = [root];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] ?? root;
            for (const { to, edge } of inAdj.get(u) ?? []) {
                if (visited.has(to)) {
                    continue;
                }
                visited.add(to);
                inTree.add(edge);
                current.vertex = to;
                current.edge = edge;
                yield snap(`In-BFS on reversed edges: ${to} can reach ${u}; keep edge ${edge}.`, 3);
                queue.push(to);
            }
        }
    }
    current.edge = -1;
    if (visited.size !== vertices.length) {
        yield snap(
            `No in-tree reaches every vertex from ${root} – the graph is not strongly connected.`,
            6,
        );
        return;
    }

    for (const edge of outTree) union.add(edge);
    for (const edge of inTree) union.add(edge);
    yield snap(
        `Union of out-tree (${outTree.size}) and in-tree (${inTree.size}) has ${union.size} edge(s), at most 2(n-1) = ${2 * (vertices.length - 1)}.`,
        4,
    );

    // Verify: forward and backward reachability inside the union.
    current.phase = "verify";
    const verify = (reversed: boolean): boolean => {
        const adj = new Map<string, string[]>(vertices.map((label) => [label, []]));
        for (const index of union) {
            const [u, v] = edgeList[index] ?? [];
            if (u === undefined || v === undefined) continue;
            if (reversed) {
                adj.get(v)?.push(u);
            } else {
                adj.get(u)?.push(v);
            }
        }
        const seen = new Set<string>([root]);
        const queue: string[] = [root];
        for (let head = 0; head < queue.length; head += 1) {
            const u = queue[head] ?? root;
            for (const to of adj.get(u) ?? []) {
                if (!seen.has(to)) {
                    seen.add(to);
                    queue.push(to);
                }
            }
        }
        return seen.size === vertices.length;
    };
    const forward = verify(false);
    current.vertex = root;
    yield snap(
        `Verification 1: ${root} reaches ${forward ? "all" : "not all"} vertices in the union.`,
        5,
    );
    const backward = verify(true);
    yield snap(
        `Verification 2: ${backward ? "all" : "not all"} vertices reach ${root} in the union.`,
        5,
    );

    yield snap(
        forward && backward
            ? `Done: ${union.size} edges form a strongly connected spanning subgraph (≤ 2·OPT).`
            : `Done: the union is not strongly connected.`,
        6,
    );
}

/** The strongly connected spanning subgraph module, registered with the engine. */
const module: AlgorithmModule = {
    id: "strongly-connected-spanning-subgraph",
    name: "Strongly Connected Spanning Subgraph",
    category: "mst",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["B", "C"],
            ["C", "D"],
            ["D", "E"],
            ["E", "A"],
            ["A", "C"],
            ["D", "B"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start from a root vertex r and an empty edge set",
        "grow an out-tree by breadth-first search from r along directed edges",
        "record each out-tree edge so r can reach every vertex",
        "grow an in-tree by breadth-first search from r along reversed edges",
        "union the two trees into one edge set",
        "verify every vertex reaches r and is reached from r",
        "done: the union is strongly connected with at most 2(n-1) edges",
    ],
    education: {
        intuition:
            "Strong connectivity needs two directions. One BFS tree from the root handles 'root to everyone'; a second BFS over reversed edges handles 'everyone to root'. Chaining them gives any-to-any reachability, and each tree is as small as a spanning tree can be.",
        invariants: [
            "The out-tree makes the root reach every visited vertex.",
            "The in-tree makes every visited vertex reach the root.",
            "The union contains only edges present in the input.",
        ],
        correctness:
            "For any u and v, the in-tree gives a directed path u to r and the out-tree gives r to v, so concatenating them is a directed u-to-v walk; the union is strongly connected. Each BFS tree has exactly n-1 edges when the graph is strongly connected, so the union has at most 2(n-1). Any strongly connected spanning subgraph needs at least n edges because every vertex must have in-degree and out-degree at least one, hence n ≤ OPT and the union is at most 2·OPT.",
        complexityRationale:
            "Each BFS scans every edge once, forward and reversed, and verification scans the union twice more, all linear. The adjacency maps and the union set store O(V + E) entries.",
        uses: [
            "Designing reliable one-way network topologies",
            "Pruning a strongly connected digraph while preserving reachability",
            "Teaching approximation via two arborescences",
        ],
        references: [
            "Khuller, Raghavachari, and Young, Approximating the Minimum Equivalent Digraph, SIAM J. Computing 1995",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 22",
        ],
        workedExample:
            "On a directed 5-cycle A→B→C→D→E→A plus A→C and D→B, the out-BFS from A keeps A→B, A→C, C→D, D→E, and the in-BFS keeps E→A, D→E, C→D, B→C. The union has six edges instead of the seven given, and walking in-tree backward then out-tree forward connects any pair.",
    },
};

export default module;
