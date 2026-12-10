/**
 * minimum-balance-path.ts – Minimum Balance (Minimum Range) Path
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds the path from a start vertex to a target vertex whose edge weights are
 * as uniform as possible, minimizing
 *
 *   max edge weight on the path − min edge weight on the path.
 *
 * This is the minimum range path, useful when a route should be consistent
 * rather than merely short. The algorithm tries every distinct edge weight L as
 * a lower bound: keep only edges of weight at least L, run a bottleneck
 * Dijkstra (minimize the largest edge on the path), and score
 * bottleneck − L. The minimum score over all L is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E · (V + E) log V) – one Dijkstra per distinct weight
 *   Space: O(V + E) for distances, predecessors, and the edge list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The start is GREEN (sorted) and the target is PURPLE (pivot).
 *   - The vertex settled by bottleneck Dijkstra is YELLOW (comparing).
 *   - A relaxed edge is BLUE (active); the best path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Works with nonnegative weights on directed or undirected graphs.
 *   - The optimal path can be taken simple: dropping a cycle cannot widen the
 *     range.
 *   - Differs from minimax (bottleneck) and maximin (widest) path problems.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphNodes, makeWeightedEdges } from "../graph/graph-util";

interface Task {
    graph?: Record<string, Array<[string, number]>>;
    start?: string;
    target?: string;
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

    const nodes = makeGraphNodes(labels.length > 0 ? labels : [start]);
    const edges = makeWeightedEdges(wadj);
    const edgeList: Array<{ u: string; v: string; w: number }> = [];
    for (const [u, list] of Object.entries(wadj)) {
        for (const [v, w] of list) edgeList.push({ u, v, w });
    }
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

    const thresholds = [...new Set(edgeList.map((e) => e.w))].sort((a, b) => a - b);
    clr();
    yield snap(
        `Collected ${edgeList.length} edges; candidate lower bounds are {${thresholds.join(", ")}}.`,
        0,
        { thresholds: thresholds.length },
    );

    let best = Infinity;
    let bestPath: string[] = [];
    let bestMax = -1;
    let bestMin = -1;
    yield snap("No path scored yet – best range starts at infinity.", 1, { best: -1 });

    for (const lower of thresholds) {
        clr();
        setN(start, "sorted");
        setN(target, "pivot");
        yield snap(`Threshold L = ${lower}: keep only edges of weight at least ${lower}.`, 2, {
            lower,
        });

        const dist = new Map<string, number>(labels.map((v) => [v, Infinity]));
        const prev = new Map<string, string | null>(labels.map((v) => [v, null]));
        dist.set(start, 0);
        const queue = [start];
        const settled = new Set<string>();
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
            if (settled.has(u)) continue;
            settled.add(u);
            setN(u, "comparing");
            yield snap(`Bottleneck Dijkstra settles ${u} with worst edge ${dist.get(u)}.`, 3, {
                lower,
                vertex: u,
                bottleneck: dist.get(u) as number,
            });
            for (const [v, w] of wadj[u] ?? []) {
                if (w < lower) continue;
                const nd = Math.max(dist.get(u) ?? 0, w);
                if (nd < (dist.get(v) ?? Infinity)) {
                    dist.set(v, nd);
                    prev.set(v, u);
                    queue.push(v);
                    setN(v, "visited");
                    setE(u, v, "active");
                    yield snap(
                        `Relax ${u} → ${v} (weight ${w}): largest edge on the path becomes ${nd}.`,
                        4,
                        { lower, vertex: v, bottleneck: nd },
                    );
                }
            }
        }

        const worst = dist.get(target) ?? Infinity;
        if (Number.isFinite(worst)) {
            const candidate = worst - lower;
            const improved = candidate < best;
            if (improved) {
                best = candidate;
                bestMax = worst;
                bestMin = lower;
                const seq: string[] = [];
                let cursor: string | null = target;
                while (cursor !== null) {
                    seq.unshift(cursor);
                    cursor = prev.get(cursor) ?? null;
                }
                bestPath = seq;
            }
            clr();
            setN(start, "sorted");
            setN(target, "pivot");
            for (const v of bestPath) setN(v, "path");
            for (let i = 0; i + 1 < bestPath.length; i += 1) {
                setE(bestPath[i] as string, bestPath[i + 1] as string, "path");
            }
            yield snap(
                improved
                    ? `Target reachable with largest edge ${worst}: range ${worst} − ${lower} = ${candidate} is a new best.`
                    : `Target reachable with largest edge ${worst}: range ${candidate} does not beat ${best}.`,
                5,
                { lower, candidate, best },
            );
        }
    }

    clr();
    if (Number.isFinite(best)) {
        setN(start, "sorted");
        setN(target, "pivot");
        for (const v of bestPath) setN(v, "path");
        for (let i = 0; i + 1 < bestPath.length; i += 1) {
            setE(bestPath[i] as string, bestPath[i + 1] as string, "path");
        }
    }
    yield snap(
        Number.isFinite(best)
            ? `Minimum balance path ${bestPath.join(" → ")} has range ${best} (min ${bestMin}, max ${bestMax}).`
            : `No path from ${start} to ${target}.`,
        6,
        {
            bestRange: Number.isFinite(best) ? best : -1,
            path: bestPath.join(" → "),
            minEdge: bestMin,
            maxEdge: bestMax,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The widest spread on a path is decided by its smallest and largest edges. Fix the smallest edge, then the best completion is the path whose largest edge is as small as possible. Trying every possible smallest edge covers the optimum.",
        invariants: [
            "Only edges of weight at least L are used under threshold L.",
            "dist[v] is the smallest possible maximum edge on a start-to-v path.",
            "The candidate worst − L is an upper bound on some real path range.",
        ],
        correctness:
            "For an optimal path P with minimum edge m and maximum edge M, the run at L = m finds a path with bottleneck at most M, so the best candidate is at most M − m. Conversely every candidate corresponds to an actual path using edges at least L, whose true range is at most worst − L. Hence the minimum candidate equals the optimal range.",
        complexityRationale:
            "There are at most E distinct thresholds and each runs one Dijkstra over O(V + E) work, giving O(E (V + E) log V) with a heap. Distances, predecessors, and the edge list need O(V + E) space.",
        uses: [
            "Choosing consistent load or latency profiles along a route",
            "Image and terrain paths that should avoid a mix of very cheap and very costly steps",
            "Teaching threshold sweeps over shortest-path subproblems",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs (1959)",
        ],
        workedExample:
            "Paths A-B-D with weights 1 and 5 have range 4, A-C-D with 4 and 1 have range 3, and A-B-C-D with 1, 2, 1 has range 1. The minimum balance path is A-B-C-D.",
    },
    id: "minimum-balance-path",
    name: "Minimum Balance Path",
    category: "shortest-path",
    complexity: { time: "O(E · (V + E) log V)", space: "O(V + E)" },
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
    },
    visualType: "graph",
    run,
    pseudocode: [
        "collect all edges and sort them by weight",
        "best ← ∞",
        "for each threshold L (each distinct edge weight)",
        "  run a bottleneck Dijkstra from start using only edges of weight ≥ L",
        "  dist[v] ← min over paths of the largest edge weight on the route",
        "  if target is reachable: best ← min(best, dist[target] − L)",
        "done: best is the minimum edge-weight range of any start-to-target path",
    ],
};

export default module;
