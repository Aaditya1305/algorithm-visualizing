/**
 * minimum-cycle-through-vertex.ts – Shortest Cycle Through a Given Vertex
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the cheapest simple cycle that contains a chosen vertex v. Removing v
 * turns the problem into a shortest-path problem: a cycle through v leaves v
 * along one incident edge, travels through the rest of the graph, and returns
 * along a different incident edge.
 *
 * For every neighbor a of v the algorithm runs Dijkstra on the graph with v
 * deleted, then closes the tour with every other neighbor b:
 *
 *   cost = w(v, a) + dist(a, b) + w(b, v)
 *
 * The minimum over all ordered neighbor pairs is the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(deg(v) · (V + E) log V) – one Dijkstra per incident edge
 *   Space: O(V + E) for distances, predecessors, and the graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The root vertex v is PURPLE (pivot).
 *   - The Dijkstra source neighbor is YELLOW (comparing).
 *   - Settled vertices are ORANGE (visited); the active edge is BLUE.
 *   - The best cycle is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Edges are treated as undirected; weights must be nonnegative.
 *   - Needs degree at least two, otherwise no cycle can contain v.
 *   - Re-running from each neighbor keeps the two incident edges distinct.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    graph?: Record<string, Array<[string, number]>>;
    vertex?: string;
}

interface Pair {
    a: string;
    b: string;
    w: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 4],
            ["D", 10],
        ],
        B: [
            ["A", 1],
            ["C", 2],
            ["D", 5],
        ],
        C: [
            ["A", 4],
            ["B", 2],
            ["D", 1],
        ],
        D: [
            ["A", 10],
            ["B", 5],
            ["C", 1],
        ],
    };
    const vertex = task.vertex ?? "A";

    const adj = new Map<string, Map<string, number>>();
    const ensure = (v: string): Map<string, number> => {
        let m = adj.get(v);
        if (!m) {
            m = new Map();
            adj.set(v, m);
        }
        return m;
    };
    for (const [u, list] of Object.entries(raw)) {
        ensure(u);
        for (const [v, w] of list) {
            ensure(v);
            const mu = ensure(u);
            const mv = ensure(v);
            const keep = Math.min(mu.get(v) ?? Infinity, mv.get(u) ?? Infinity, w);
            mu.set(v, keep);
            mv.set(u, keep);
        }
    }
    const labels = [...adj.keys()].sort();

    const nodes: VisualEntity[] = labels.map((label) => ({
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
    const pairs: Pair[] = [];
    const seen = new Set<string>();
    for (const u of labels) {
        for (const [v, w] of [...(adj.get(u) ?? new Map())].sort((x, y) =>
            x[0].localeCompare(y[0]),
        )) {
            const id = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (seen.has(id)) continue;
            seen.add(id);
            pairs.push({ a: u, b: v, w });
        }
    }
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
    const setN = (v: string, s: EntityState): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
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

    const incident = [...(adj.get(vertex) ?? new Map())]
        .map(([n, w]) => ({ n, w }))
        .sort((x, y) => x.n.localeCompare(y.n));

    clr();
    setN(vertex, "pivot");
    yield snap(
        `Looking for the cheapest cycle through ${vertex}; it has ${incident.length} incident edge${incident.length === 1 ? "" : "s"}.`,
        0,
        { degree: incident.length, best: -1 },
    );

    let best = Infinity;
    let bestCycle = "";
    yield snap(`No cycle recorded yet – the best cost starts at infinity.`, 1, {
        degree: incident.length,
        best: -1,
    });

    if (incident.length < 2) {
        yield snap(`${vertex} has fewer than two neighbors, so no cycle can pass through it.`, 7, {
            degree: incident.length,
            best: -1,
        });
        return;
    }

    for (let i = 0; i < incident.length; i += 1) {
        const source = incident[i] as { n: string; w: number };
        clr();
        setN(vertex, "pivot");
        setN(source.n, "comparing");
        yield snap(
            `Route the cycle out of ${vertex} through ${source.n} (edge weight ${source.w}).`,
            2,
            { neighbor: source.n, best: Number.isFinite(best) ? best : -1 },
        );

        const dist = new Map<string, number>();
        const prev = new Map<string, string | null>();
        for (const v of labels) {
            dist.set(v, Infinity);
            prev.set(v, null);
        }
        dist.set(source.n, 0);
        const queue = [source.n];
        while (queue.length > 0) {
            let pick = 0;
            for (let q = 1; q < queue.length; q += 1) {
                const a = queue[q] as string;
                const b = queue[pick] as string;
                if (
                    (dist.get(a) ?? Infinity) < (dist.get(b) ?? Infinity) ||
                    ((dist.get(a) ?? 0) === dist.get(b) && a < b)
                ) {
                    pick = q;
                }
            }
            const u = queue.splice(pick, 1)[0] as string;
            if (u === vertex) continue;
            setN(u, "comparing");
            yield snap(
                `Dijkstra settles ${u} at distance ${dist.get(u)} from ${source.n} (vertex ${vertex} is excluded).`,
                3,
                { vertex: u, distance: dist.get(u) as number },
            );
            for (const [v, w] of [...(adj.get(u) ?? new Map())].sort((x, y) =>
                x[0].localeCompare(y[0]),
            )) {
                if (v === vertex) continue;
                const nd = (dist.get(u) as number) + w;
                if (nd < (dist.get(v) ?? Infinity)) {
                    dist.set(v, nd);
                    prev.set(v, u);
                    queue.push(v);
                    setN(v, "visited");
                    const e = edgeOf(u, v);
                    if (e) e.state = "active";
                    yield snap(`Relax ${u} → ${v}: distance falls to ${nd}.`, 3, {
                        vertex: v,
                        distance: nd,
                    });
                }
            }
        }

        for (let j = 0; j < incident.length; j += 1) {
            if (j === i) continue;
            const back = incident[j] as { n: string; w: number };
            yield snap(`Try closing the cycle through ${back.n} (edge weight ${back.w}).`, 4, {
                neighbor: back.n,
                best: Number.isFinite(best) ? best : -1,
            });
            const d = dist.get(back.n) ?? Infinity;
            if (!Number.isFinite(d)) continue;
            const candidate = source.w + d + back.w;
            yield snap(
                `Candidate cycle ${vertex} → ${source.n} … ${back.n} → ${vertex} costs ${candidate}.`,
                5,
                { candidate, best: Number.isFinite(best) ? best : -1 },
            );
            if (candidate < best) {
                best = candidate;
                const middle: string[] = [];
                let cursor: string | null = back.n;
                while (cursor !== null) {
                    middle.unshift(cursor);
                    cursor = prev.get(cursor) ?? null;
                }
                bestCycle = [vertex, ...middle, vertex].join(" → ");
                clr();
                setN(vertex, "pivot");
                for (const v of [vertex, ...middle]) setN(v, "path");
                for (let k = 0; k + 1 < middle.length; k += 1) {
                    const e = edgeOf(middle[k] as string, middle[k + 1] as string);
                    if (e) e.state = "path";
                }
                const eOut = edgeOf(vertex, source.n);
                const eBack = edgeOf(back.n, vertex);
                if (eOut) eOut.state = "path";
                if (eBack) eBack.state = "path";
                yield snap(`New best cycle costs ${best}: ${bestCycle}.`, 6, {
                    best,
                    cycle: bestCycle,
                });
            }
        }
    }

    clr();
    if (Number.isFinite(best)) {
        const seq = bestCycle.split(" → ");
        for (const v of seq) setN(v, "path");
        for (let k = 0; k + 1 < seq.length; k += 1) {
            const e = edgeOf(seq[k] as string, seq[k + 1] as string);
            if (e) e.state = "path";
        }
    } else {
        setN(vertex, "pivot");
    }
    yield snap(
        Number.isFinite(best)
            ? `Cheapest cycle through ${vertex} costs ${best}: ${bestCycle}.`
            : `No cycle passes through ${vertex}.`,
        7,
        { best: Number.isFinite(best) ? best : -1, cycle: bestCycle },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Any cycle through v uses exactly two distinct edges incident to v. Delete v, pick the first incident edge, and find the shortest path to every other neighbor; adding the two incident edges closes a cycle. Taking the minimum over all choices of the first edge gives the cheapest cycle.",
        invariants: [
            "The Dijkstra graph never contains v, so an interior path cannot pass through v.",
            "Each candidate uses two distinct incident edges because the closing neighbor differs from the source.",
            "Every simple cycle through v is examined exactly once per direction.",
        ],
        correctness:
            "A simple cycle through v splits at v into two distinct incident edges and a path between their other endpoints that avoids v. The algorithm enumerates every ordered pair of distinct incident edges and, for each, uses the shortest v-free path, which is no longer than the corresponding segment of any cycle. Hence the minimum candidate equals the minimum cycle.",
        complexityRationale:
            "There are deg(v) sources and each Dijkstra costs O((V + E) log V). Closing the tour scans deg(v) neighbors per source, which is dominated. Distances, predecessors, and adjacency need O(V + E) space.",
        uses: [
            "Finding the tightest loop through a hub in a road or pipe network",
            "Detecting short cycles around a specified sensor or station",
            "Teaching how a cycle problem reduces to shortest paths",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths and graph search",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs (1959)",
        ],
        workedExample:
            "For the triangle A-B-C with weights AB=1, BC=2, CA=4, the cycle through A costs 1+2+4=7. A second route A-B-D-A with weights 1, 5, 10 costs 16, so the answer stays 7.",
    },
    id: "minimum-cycle-through-vertex",
    name: "Minimum Cycle Through a Vertex",
    category: "shortest-path",
    complexity: { time: "O(deg(v)·(V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 4],
                ["D", 10],
            ],
            B: [
                ["A", 1],
                ["C", 2],
                ["D", 5],
            ],
            C: [
                ["A", 4],
                ["B", 2],
                ["D", 1],
            ],
            D: [
                ["A", 10],
                ["B", 5],
                ["C", 1],
            ],
        },
        vertex: "A",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "remove vertex v and list its incident edges as (neighbor, weight) pairs",
        "best ← ∞ and record no cycle yet",
        "for each neighbor a of v",
        "  run Dijkstra from a in the graph without v",
        "  for each other neighbor b of v",
        "    if a reaches b: candidate ← w(v,a) + dist(a,b) + w(v,b)",
        "    if candidate < best: keep this cycle",
        "done: report the cheapest cycle through v, or none",
    ],
};

export default module;
