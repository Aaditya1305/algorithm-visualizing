/**
 * parity-shortest-path.ts – Shortest Path With Edge-Count Parity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the cheapest path from a start vertex to a target vertex whose number
 * of edges has a required parity (an even or an odd count). A path with an odd
 * edge count can be cheaper than the ordinary shortest path, so a plain
 * Dijkstra is not enough.
 *
 * The trick is to search a lifted graph: every vertex v becomes two states
 * (v, 0) and (v, 1), where the second component is the parity of the edges used
 * so far. Traversing any edge flips the parity, so the answer is the distance
 * to (target, required parity).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E) log V) – Dijkstra on 2V states and 2E lifted edges
 *   Space: O(V + E) for distances, predecessors, and the queue
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The popped state vertex is YELLOW (comparing).
 *   - A vertex whose state improves is ORANGE (visited).
 *   - The edge used for a relaxation is BLUE (active).
 *   - The final parity path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires nonnegative edge weights, like ordinary Dijkstra.
 *   - The lifted graph doubles the state space but keeps the structure.
 *   - Odd and even paths can differ in cost, so parity is a real constraint.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface Task {
    graph?: Record<string, Array<[string, number]>>;
    start?: string;
    target?: string;
    parity?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const wadj: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 4],
        ],
        B: [
            ["C", 2],
            ["D", 5],
        ],
        C: [["D", 1]],
        D: [],
    };
    const labels = [
        ...new Set([
            ...Object.keys(wadj),
            ...Object.values(wadj).flatMap((vs) => vs.map(([v]) => v)),
        ]),
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "D";
    const wantParity = task.parity === 1 ? 1 : 0;

    const nodes = makeGraphNodes(labels.length > 0 ? labels : [start]);
    const edges = makeWeightedEdges(wadj);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const setE = (a: string, b: string, s: EntityState): void => {
        const e = edges.find((x) => x.sourceId === `node-${a}` && x.targetId === `node-${b}`);
        if (e) e.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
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

    if (labels.length === 0) {
        yield snap("Empty graph – no path to find.", 0);
        return;
    }

    const key = (v: string, p: number): string => `${v}#${p}`;
    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    for (const v of labels) {
        dist.set(key(v, 0), Infinity);
        dist.set(key(v, 1), Infinity);
    }
    dist.set(key(start, 0), 0);
    prev.set(key(start, 0), null);
    const queue: Array<{ v: string; p: number; d: number }> = [{ v: start, p: 0, d: 0 }];

    clr();
    setN(start, "highlight");
    yield snap(
        `Searching for a path from ${start} to ${target} with ${wantParity === 0 ? "an even" : "an odd"} number of edges.`,
        0,
        { parity: wantParity, queued: queue.length },
    );

    yield snap(
        `Start state (${start}, 0) has distance 0; the parity of a path is the parity of its edge count.`,
        1,
        { parity: wantParity, queued: queue.length },
    );

    while (queue.length > 0) {
        yield snap(
            `Priority queue holds ${queue.length} state${queue.length === 1 ? "" : "s"}; the smallest tentative distance is safe to settle.`,
            2,
            { queued: queue.length, parity: wantParity },
        );

        let best = 0;
        for (let i = 1; i < queue.length; i += 1) {
            const a = queue[i] as { v: string; p: number; d: number };
            const b = queue[best] as { v: string; p: number; d: number };
            if (a.d < b.d || (a.d === b.d && key(a.v, a.p) < key(b.v, b.p))) best = i;
        }
        const cur = queue.splice(best, 1)[0] as { v: string; p: number; d: number };
        if (cur.d > (dist.get(key(cur.v, cur.p)) ?? Infinity)) continue;

        clr();
        setN(cur.v, "comparing");
        yield snap(`Pop state (${cur.v}, ${cur.p}) at distance ${cur.d}.`, 3, {
            vertex: cur.v,
            parity: cur.p,
            distance: cur.d,
        });

        yield snap(`Scan edges leaving ${cur.v}; each one flips the parity.`, 4, {
            vertex: cur.v,
            parity: cur.p,
        });

        for (const [v, w] of wadj[cur.v] ?? []) {
            const np = 1 - cur.p;
            const nd = cur.d + w;
            if (nd < (dist.get(key(v, np)) ?? Infinity)) {
                dist.set(key(v, np), nd);
                prev.set(key(v, np), key(cur.v, cur.p));
                queue.push({ v, p: np, d: nd });
                clr();
                setN(cur.v, "comparing");
                setN(v, "visited");
                setE(cur.v, v, "active");
                yield snap(`Relax ${cur.v} → ${v}: state (${v}, ${np}) improves to ${nd}.`, 5, {
                    vertex: v,
                    parity: np,
                    distance: nd,
                });
            }
        }
    }

    const answer = dist.get(key(target, wantParity)) ?? Infinity;
    clr();
    let path = "";
    let hops = 0;
    if (Number.isFinite(answer)) {
        const seq: string[] = [];
        let cursor: string | null = key(target, wantParity);
        while (cursor !== null) {
            seq.unshift(cursor.split("#")[0] as string);
            cursor = prev.get(cursor) ?? null;
        }
        path = seq.join(" → ");
        hops = seq.length - 1;
        for (const v of seq) setN(v, "path");
        for (let i = 0; i + 1 < seq.length; i += 1) {
            setE(seq[i] as string, seq[i + 1] as string, "path");
        }
    }
    yield snap(
        Number.isFinite(answer)
            ? `Shortest ${wantParity === 0 ? "even" : "odd"} path ${start} to ${target} costs ${answer}: ${path}.`
            : `No ${wantParity === 0 ? "even" : "odd"} path from ${start} to ${target}.`,
        6,
        {
            distance: Number.isFinite(answer) ? answer : -1,
            parity: wantParity,
            path,
            edges: hops,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Track the parity of the edge count as an extra state component. Every edge flips that bit, so a shortest-path search on the doubled state space finds the cheapest path with the required parity, even when the ordinary shortest path has the wrong parity.",
        invariants: [
            "A state (v, p) means v was reached using a number of edges with parity p.",
            "Settled states have final distances because all edge weights are nonnegative.",
            "Every relaxation moves to the opposite parity state.",
        ],
        correctness:
            "The lifted graph has a vertex for each (original vertex, parity) pair and an edge for each original edge, connecting the opposite parity. Paths in the lifted graph correspond exactly to original walks together with their edge-count parity. Dijkstra returns the minimum distance to (target, required parity), which is precisely the shortest path with that parity.",
        complexityRationale:
            "There are 2V states and 2E lifted edges. A binary heap Dijkstra runs in O((2V + 2E) log(2V)) = O((V + E) log V) time, and the distance and predecessor maps use O(V) space.",
        uses: [
            "Routing problems where a path must alternate or end on a specific side",
            "Bipartite and parity-constrained graph puzzles",
            "Checking whether a cheap path can be forced to a given parity",
        ],
        references: [
            "Dijkstra, A Note on Two Problems in Connexion with Graphs (1959)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, single-source shortest paths",
        ],
        workedExample:
            "With edges A-B 1, A-C 4, B-C 2, B-D 5, C-D 1, the even paths to D are A-C-D (cost 5) and A-B-D (cost 6), while A-B-C-D has cost 4 but three edges. The even answer is 5 and the odd answer is 4.",
    },
    id: "parity-shortest-path",
    name: "Parity Shortest Path",
    category: "shortest-path",
    complexity: { time: "O((V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 4],
            ],
            B: [
                ["C", 2],
                ["D", 5],
            ],
            C: [["D", 1]],
            D: [],
        },
        start: "A",
        target: "D",
        parity: 0,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize dist[start][0] ← 0 and every other state to ∞",
        "insert the start state (start, 0) into the priority queue",
        "while the priority queue still holds a state",
        "  pop the state (u, p) with the smallest tentative distance",
        "  for each edge u→v of weight w",
        "    if dist[u][p] + w < dist[v][1−p], relax and enqueue (v, 1−p)",
        "report dist[target][parity] and rebuild the path from predecessors",
    ],
};

export default module;
