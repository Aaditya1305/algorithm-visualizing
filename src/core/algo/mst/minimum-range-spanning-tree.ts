/**
 * minimum-range-spanning-tree.ts – Minimum Range Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Among all spanning trees, find one whose largest edge weight minus its
 * smallest edge weight is as small as possible. This is useful when a tree is
 * judged by the spread of its edge costs rather than their sum.
 *
 * Sort the edges by weight and slide a window [l, r] over them. For a fixed l,
 * grow r until the window's edges connect all vertices; the window range is an
 * upper bound on a spanning tree's range. Advancing l and repeating considers
 * every possible minimum edge, and the best window range is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E² α(V)) – one union-find sweep per left endpoint
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge entering the window is YELLOW (comparing).
 *   - Edges currently chosen by the window are ORANGE (visited).
 *   - The best tree found so far is CYAN (path) when the window connects.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact; no approximation is involved.
 *   - A minimum bottleneck tree is not always a minimum range tree.
 *   - Parallel edges and repeated weights are handled by the tie-break.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["B", "C", 1],
        ["C", "D", 5],
        ["D", "E", 2],
        ["A", "C", 7],
        ["B", "D", 6],
        ["C", "E", 8],
        ["A", "E", 9],
    ];
    const n = vertices.length;
    const m = edgeList.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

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
    const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        edgeStates: Map<number, EntityState>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge, i) => ({ ...edge, state: edgeStates.get(i) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    if (n === 0 || m === 0) {
        yield snap("Empty graph – no spanning tree exists.", 0, new Map(), { bestRange: -1 });
        return;
    }

    const weight = (i: number): number => edgeList[i]?.[2] ?? 0;
    const order = Array.from({ length: m }, (_, i) => i).sort(
        (a, b) => weight(a) - weight(b) || a - b,
    );

    const sortedStates = new Map<number, EntityState>();
    for (const i of order) sortedStates.set(i, "visited");
    yield snap(
        `Sorted ${m} edges by weight: ${order.map((i) => `${edgeList[i]?.[0]}–${edgeList[i]?.[1]}(${weight(i)})`).join(", ")}.`,
        0,
        sortedStates,
        { bestRange: -1 },
    );

    let best = Infinity;
    let bestChosen: number[] = [];
    let bestLow = -1;
    let bestHigh = -1;
    yield snap("No spanning tree measured yet – best range starts at infinity.", 1, new Map(), {
        bestRange: -1,
    });

    for (let l = 0; l < m; l += 1) {
        yield snap(
            `Window starts at edge ${order[l]} with weight ${weight(order[l] as number)}.`,
            2,
            new Map([[order[l] as number, "comparing"]]),
            { bestRange: Number.isFinite(best) ? best : -1 },
        );

        const parent = new Map<number, number>(vertices.map((_, i) => [i, i]));
        const find = (x: number): number => {
            let r = x;
            while ((parent.get(r) ?? r) !== r) r = parent.get(r) as number;
            while ((parent.get(x) ?? x) !== x) {
                const next = parent.get(x) as number;
                parent.set(x, r);
                x = next;
            }
            return r;
        };
        let components = n;
        const chosen: number[] = [];

        yield snap(`Reset union-find: ${components} components, window empty.`, 3, new Map(), {
            bestRange: Number.isFinite(best) ? best : -1,
        });

        for (let r = l; r < m; r += 1) {
            const edgeIndex = order[r] as number;
            const [u, v] = edgeList[edgeIndex] ?? [];
            const a = index.get(u ?? "");
            const b = index.get(v ?? "");
            let joined = false;
            if (a !== undefined && b !== undefined) {
                const ra = find(a);
                const rb = find(b);
                if (ra !== rb) {
                    parent.set(ra, rb);
                    components -= 1;
                    joined = true;
                    chosen.push(edgeIndex);
                }
            }

            const addStates = new Map<number, EntityState>();
            for (const ci of chosen) addStates.set(ci, "visited");
            addStates.set(edgeIndex, "comparing");
            yield snap(
                `Add edge ${u}–${v} (weight ${weight(edgeIndex)}): ${joined ? "it joins two components" : "it closes a cycle and is ignored"}.`,
                4,
                addStates,
                { bestRange: Number.isFinite(best) ? best : -1, components },
            );

            if (components === 1) {
                const range = weight(edgeIndex) - weight(order[l] as number);
                const improved = range < best;
                if (improved) {
                    best = range;
                    bestChosen = chosen.slice();
                    bestLow = weight(order[l] as number);
                    bestHigh = weight(edgeIndex);
                }
                const connectStates = new Map<number, EntityState>();
                for (const ci of chosen) connectStates.set(ci, "path");
                yield snap(
                    improved
                        ? `Window connects all vertices with range ${range} – new best spanning tree.`
                        : `Window connects all vertices with range ${range}; the best stays ${best}.`,
                    5,
                    connectStates,
                    { bestRange: best, low: bestLow, high: bestHigh },
                );
                break;
            }
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const ei of bestChosen) finalStates.set(ei, "path");
    yield snap(
        Number.isFinite(best)
            ? `Minimum range spanning tree has range ${best} (edges from ${bestLow} to ${bestHigh}).`
            : "The graph is disconnected – no spanning tree exists.",
        6,
        finalStates,
        {
            bestRange: Number.isFinite(best) ? best : -1,
            low: bestLow,
            high: bestHigh,
            treeEdges: bestChosen.map((i) => `${edgeList[i]?.[0]}-${edgeList[i]?.[1]}`),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A tree's range is decided by its lightest and heaviest edges. Fix the lightest edge and take the first heavier edge that connects everything: that window is the cheapest completion for that minimum. Trying every minimum edge covers the optimum.",
        invariants: [
            "The window edges are processed in nondecreasing weight.",
            "The chosen edges inside a window form a forest.",
            "When the window connects all vertices, its chosen edges are a spanning tree.",
        ],
        correctness:
            "Let T* be an optimal tree with minimum edge weight w_min and maximum w_max. When l points at an edge of weight w_min, the window reaches the edge of weight w_max and connects, so the best range is at most w_max − w_min. Conversely every connecting window yields a spanning tree whose range is at most the window range, so the best range is at least the optimum. The two bounds meet.",
        complexityRationale:
            "There are E left endpoints and each scans up to E right endpoints with near-constant union-find operations, giving O(E² α(V)). Storage is the vertex and edge lists plus the disjoint-set array.",
        uses: [
            "Robust network design where any single link level dominates",
            "Clustering with balanced edge lengths",
            "Teaching sliding-window optimization over matroids",
        ],
        references: [
            "Camerini, Maffioli, Martello, and Toth, Most and least uniform spanning trees (1986)",
            "Kruskal, On the shortest spanning subtree of a graph (1956)",
        ],
        workedExample:
            "With edges of weights 1, 2, 4, 5 arranged so the tree must use 1 and 5, its range is 4. A different tree using 2 and 4 has range 2 and wins even though its total weight may be larger.",
    },
    id: "minimum-range-spanning-tree",
    name: "Minimum Range Spanning Tree",
    category: "mst",
    complexity: { time: "O(E² α(V))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 4],
            ["B", "C", 1],
            ["C", "D", 5],
            ["D", "E", 2],
            ["A", "C", 7],
            ["B", "D", 6],
            ["C", "E", 8],
            ["A", "E", 9],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort all edges by increasing weight",
        "best ← ∞",
        "for each left endpoint l of the sorted list",
        "  reset union-find over the vertices",
        "  for r from l upward: add edge r to the window",
        "    if the window connects all vertices: update best with w[r] − w[l]; stop this window",
        "done: best is the minimum edge-weight range of any spanning tree",
    ],
};

export default module;
