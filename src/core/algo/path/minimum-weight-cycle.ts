/**
 * minimum-weight-cycle.ts – Lightest Simple Cycle in an Undirected Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cycle is a closed walk with no repeated vertices. For every edge (u, v, w)
 * the algorithm removes that edge and asks Dijkstra for the shortest u-to-v
 * path in what remains. Adding the removed edge closes a simple cycle of cost
 * w + dist(u, v). The cheapest such candidate over all edges is the lightest
 * cycle. The trick is that a cycle must use at least one edge, and deleting any
 * one of its edges leaves a path between that edge's endpoints.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · (V + E) log V) – one Dijkstra per edge
 *   Space: O(V + E) for the graph, distances, and predecessors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge currently removed is RED (error).
 *   - The Dijkstra frontier is YELLOW (comparing); settled vertices ORANGE.
 *   - The relaxed edge is BLUE (active).
 *   - The best cycle found so far is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Weights must be nonnegative for Dijkstra.
 *   - Parallel edges are collapsed to the cheapest one.
 *   - Self-loops are ignored; the reported cycle has at least three vertices.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Pair {
    a: string;
    b: string;
    w: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, Array<[string, number]>> } | null) ?? {};
    const raw: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 2],
            ["C", 5],
        ],
        B: [
            ["A", 2],
            ["C", 1],
            ["D", 4],
        ],
        C: [
            ["A", 5],
            ["B", 1],
            ["D", 2],
        ],
        D: [
            ["B", 4],
            ["C", 2],
            ["E", 3],
        ],
        E: [["D", 3]],
    };

    // Collapse the adjacency list into unique undirected pairs.
    const weightByPair = new Map<string, number>();
    const labels = new Set<string>();
    for (const [u, list] of Object.entries(raw)) {
        labels.add(u);
        for (const [v, w] of list) {
            labels.add(v);
            if (u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            weightByPair.set(key, Math.min(weightByPair.get(key) ?? Infinity, w));
        }
    }
    const vertices = [...labels].sort();
    const pairs: Pair[] = [...weightByPair.entries()]
        .map(([key, w]) => {
            const [a, b] = key.split("|");
            return { a: a ?? "", b: b ?? "", w };
        })
        .sort((x, y) => x.a.localeCompare(y.a) || x.b.localeCompare(y.b));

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
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges: VisualEdge[] = pairs.map((p, i) => ({
        id: `edge-${i}`,
        sourceId: `node-${p.a}`,
        targetId: `node-${p.b}`,
        label: String(p.w),
        state: "idle",
        directed: false,
    }));

    const edgeOf = (a: string, b: string): VisualEdge | undefined => {
        const i = pairs.findIndex((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
        return i >= 0 ? edges[i] : undefined;
    };
    const setNode = (v: string, state: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = state;
    };
    const clear = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    // Frame for pseudocode line 0: the untouched graph.
    yield snap(
        `Looking for the lightest cycle among ${vertices.length} vertices and ${pairs.length} edges.`,
        0,
        { best: -1, edges: pairs.length },
    );

    let best = Infinity;
    let bestPath: string[] = [];
    let bestEdge = -1;

    for (let i = 0; i < pairs.length; i += 1) {
        const pair = pairs[i];
        if (!pair) continue;
        clear();
        setNode(pair.a, "comparing");
        setNode(pair.b, "comparing");
        const removed = edges[i];
        if (removed) removed.state = "error";
        yield snap(
            `Consider edge ${pair.a}–${pair.b} (weight ${pair.w}) as the closing edge.`,
            1,
            { best: Number.isFinite(best) ? best : -1, edge: `${pair.a}-${pair.b}` },
        );
        yield snap(
            `Remove ${pair.a}–${pair.b}; any cycle using it becomes a path between its endpoints.`,
            2,
            { best: Number.isFinite(best) ? best : -1 },
        );

        // Dijkstra from pair.a to pair.b on the graph without edge i.
        const adjacency = new Map<string, Array<[string, number]>>();
        for (const v of vertices) adjacency.set(v, []);
        pairs.forEach((p, index) => {
            if (index === i) return;
            adjacency.get(p.a)?.push([p.b, p.w]);
            adjacency.get(p.b)?.push([p.a, p.w]);
        });

        const dist = new Map<string, number>();
        const prev = new Map<string, string | null>();
        const settled = new Set<string>();
        for (const v of vertices) {
            dist.set(v, Infinity);
            prev.set(v, null);
        }
        dist.set(pair.a, 0);
        const queue: string[] = [pair.a];

        while (queue.length > 0) {
            let pick = 0;
            for (let q = 1; q < queue.length; q += 1) {
                const candidate = queue[q] ?? "";
                const incumbent = queue[pick] ?? "";
                if (
                    (dist.get(candidate) ?? Infinity) < (dist.get(incumbent) ?? Infinity) ||
                    ((dist.get(candidate) ?? 0) === (dist.get(incumbent) ?? 0) &&
                        candidate < incumbent)
                ) {
                    pick = q;
                }
            }
            const u = queue.splice(pick, 1)[0];
            if (u === undefined || settled.has(u)) continue;
            settled.add(u);
            setNode(u, "visited");
            yield snap(
                `Settle ${u} at distance ${dist.get(u)} from ${pair.a}.`,
                3,
                { vertex: u, distance: dist.get(u) as number },
            );
            if (u === pair.b) break;
            for (const [v, w] of adjacency.get(u) ?? []) {
                const next = (dist.get(u) ?? Infinity) + w;
                if (next < (dist.get(v) ?? Infinity)) {
                    dist.set(v, next);
                    prev.set(v, u);
                    queue.push(v);
                    setNode(v, "comparing");
                    const relaxed = edgeOf(u, v);
                    if (relaxed) relaxed.state = "active";
                    yield snap(`Relax ${u} → ${v}: distance falls to ${next}.`, 3, {
                        vertex: v,
                        distance: next,
                    });
                }
            }
        }

        const back = dist.get(pair.b) ?? Infinity;
        if (Number.isFinite(back)) {
            const candidate = pair.w + back;
            yield snap(
                `Path ${pair.a} … ${pair.b} costs ${back}; closing it gives a cycle of weight ${candidate}.`,
                4,
                { candidate, best: Number.isFinite(best) ? best : -1 },
            );
            if (candidate < best) {
                best = candidate;
                bestEdge = i;
                const path: string[] = [];
                let cursor: string | null = pair.b;
                while (cursor !== null) {
                    path.unshift(cursor);
                    cursor = prev.get(cursor) ?? null;
                }
                bestPath = path;
                clear();
                for (const v of path) setNode(v, "path");
                for (let j = 0; j + 1 < path.length; j += 1) {
                    const e = edgeOf(path[j] ?? "", path[j + 1] ?? "");
                    if (e) e.state = "path";
                }
                const closing = edges[i];
                if (closing) closing.state = "path";
                yield snap(
                    `New lightest cycle: ${[...path, path[0]].join(" → ")} with weight ${best}.`,
                    5,
                    { best, cycle: [...path, path[0]].join("→") },
                );
            }
        } else {
            yield snap(
                `${pair.b} is unreachable from ${pair.a} without this edge – no cycle closes here.`,
                4,
                { best: Number.isFinite(best) ? best : -1 },
            );
        }

        const restored = edges[i];
        if (restored) restored.state = "idle";
        yield snap(`Restore ${pair.a}–${pair.b} and move to the next edge.`, 6, {
            best: Number.isFinite(best) ? best : -1,
        });
    }

    clear();
    if (Number.isFinite(best)) {
        for (const v of bestPath) setNode(v, "path");
        for (let j = 0; j + 1 < bestPath.length; j += 1) {
            const e = edgeOf(bestPath[j] ?? "", bestPath[j + 1] ?? "");
            if (e) e.state = "path";
        }
        const closing = edges[bestEdge];
        if (closing) closing.state = "path";
    }

    // Frame for pseudocode line 7: the answer.
    yield snap(
        Number.isFinite(best)
            ? `Lightest cycle: ${[...bestPath, bestPath[0]].join(" → ")} with weight ${best}.`
            : "No cycle exists in this graph.",
        7,
        { best: Number.isFinite(best) ? best : -1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every cycle contains at least one edge. If you delete that edge, the rest of the cycle becomes a path between its endpoints, and no path can be cheaper than the shortest one. So for each edge, delete it, run Dijkstra, and price the best cycle that uses it as w + dist. The minimum over edges is the lightest cycle.",
        invariants: [
            "Each candidate is a simple cycle: a shortest path is simple and the closing edge is not on it.",
            "Deleting exactly one edge prevents the trivial zero-length path along that edge.",
            "The best value only decreases as more edges are examined.",
        ],
        correctness:
            "Let C be a lightest cycle and let e be any edge of C. Removing e from C leaves a path between e's endpoints, so the Dijkstra distance is at most the weight of C minus e. The candidate for e is therefore at most the weight of C. Every candidate is itself a cycle, so it is at least the optimum. The minimum over edges equals the weight of C.",
        complexityRationale:
            "There are E edges and each Dijkstra costs O((V + E) log V) with a heap, so the total is O(E (V + E) log V). Distance maps, predecessors, and the adjacency list use O(V + E) space.",
        uses: [
            "Finding the shortest closed route in a road or utility network",
            "Detecting tight feedback loops in dependency graphs",
            "A subroutine for cycle-space and planarity computations",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
            "Itai and Rodeh, \"Finding a minimum circuit in a graph\", SIAM Journal on Computing, 1978",
        ],
        workedExample:
            "On a triangle A-B-C with weights 2, 1, 5: deleting A-B gives path A-C-B of cost 5+1 = 6, closed by 2, so 8. Deleting B-C gives A-B-C path 2+5 = 7, closed by 1, so 8. Deleting A-C gives A-B-C path 2+1 = 3, closed by 5, so 8. The cycle weight is 8.",
    },
    id: "minimum-weight-cycle",
    name: "Minimum Weight Cycle",
    category: "shortest-path",
    complexity: { time: "O(E·(V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 2],
                ["C", 5],
            ],
            B: [
                ["A", 2],
                ["C", 1],
                ["D", 4],
            ],
            C: [
                ["A", 5],
                ["B", 1],
                ["D", 2],
            ],
            D: [
                ["B", 4],
                ["C", 2],
                ["E", 3],
            ],
            E: [["D", 3]],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "best ← ∞ and no cycle recorded",
        "for each edge e = (u, v, w) of the graph",
        "  remove e from the graph",
        "  run Dijkstra from u to v in the remaining graph",
        "  if v is reachable: candidate ← w + dist(v)",
        "  if candidate < best: remember this cycle",
        "  restore e and continue with the next edge",
        "done: report the lightest cycle found, or none",
    ],
};

export default module;
