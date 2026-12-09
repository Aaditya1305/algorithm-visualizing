/**
 * random-geometric-graph.ts – Random Geometric Graph G(n, r)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The random geometric graph places n points uniformly at random in the unit
 * square and joins two points exactly when their Euclidean distance is at most
 * r. It is the simplest spatial network model: edges are local, the graph is
 * undirected, and the degree distribution depends strongly on the radius.
 *
 * A seeded mulberry32 generator makes the point set reproducible. Pairs are
 * examined in lexicographic order, so the same seed and radius always produce
 * the same edge set.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – every pair is tested
 *   Space: O(n + m) for the points and the edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The point just placed is YELLOW (comparing).
 *   - The other endpoint of the examined pair is BLUE (active).
 *   - New edges turn GREEN (highlight) and the rest stay idle.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The graph is undirected and simple.
 *   - r = 0 gives an empty graph; r ≥ √2 gives the complete graph.
 *   - For large n the threshold for connectivity is near r = √(log n / (π n)).
 */

import type { AlgorithmModule, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface GeoInput {
    n?: number;
    radius?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GeoInput | null) ?? {};
    const n = Math.max(2, Math.min(12, Math.floor(Number(task.n ?? 8)) || 8));
    const radius = Math.max(0, Math.min(2, Number(task.radius ?? 0.35)));
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const labels = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const rng = makeRng(seed);
    const nodes = makeGraphNodes(labels);
    const points: Array<[number, number]> = [];
    const edges: VisualEdge[] = [];
    let step = 0;

    const snap = (
        description: string,
        line: number,
        options: {
            placed?: number;
            current?: number;
            partner?: number;
            meta?: Record<string, number | string | boolean | number[][] | string[]>;
        } = {},
    ): VisualFrame => {
        const placed = options.placed ?? points.length;
        const entities = nodes.map((node, i) => {
            let state = node.state;
            if (i < placed) {
                state = "visited";
            }
            if (i === options.partner) {
                state = "active";
            }
            if (i === options.current) {
                state = "comparing";
            }
            if (i >= placed) {
                state = "unvisited";
            }
            return { ...node, state };
        });
        const visualEdges = edges.map((edge, i) => ({
            ...edge,
            state: i === edges.length - 1 ? ("highlight" as const) : ("idle" as const),
        }));
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                n,
                radius,
                seed,
                edges: edges.map((edge) => edge.id.replace("edge-", "")),
                ...options.meta,
            },
        };
    };

    yield snap(`Place ${n} points in the unit square and join pairs within r = ${radius}.`, 0, {
        placed: 0,
    });

    for (let i = 0; i < n; i += 1) {
        const x = rng();
        const y = rng();
        points.push([x, y]);
        yield snap(`Point ${labels[i]} lands at (${x.toFixed(3)}, ${y.toFixed(3)}).`, 1, {
            placed: i + 1,
            current: i,
        });
        for (let j = 0; j < i; j += 1) {
            yield snap(`Consider the pair ${labels[j]}–${labels[i]}.`, 2, {
                placed: i + 1,
                current: i,
                partner: j,
            });
            const [xj, yj] = points[j] as [number, number];
            const dx = x - xj;
            const dy = y - yj;
            const distance = Math.sqrt(dx * dx + dy * dy);
            yield snap(`Distance ${labels[j]}–${labels[i]} is ${distance.toFixed(4)}.`, 3, {
                placed: i + 1,
                current: i,
                partner: j,
                meta: { distance },
            });
            if (distance <= radius) {
                edges.push({
                    id: `edge-${labels[j]}-${labels[i]}`,
                    sourceId: `node-${labels[j]}`,
                    targetId: `node-${labels[i]}`,
                    label: distance.toFixed(2),
                    state: "highlight",
                    directed: false,
                });
                yield snap(
                    `${distance.toFixed(4)} ≤ ${radius}, so add edge ${labels[j]}–${labels[i]}.`,
                    4,
                    { placed: i + 1, current: i, partner: j, meta: { distance } },
                );
            }
        }
    }

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "idle";
    }
    yield snap(`Done – the geometric graph has ${n} vertices and ${edges.length} edge(s).`, 5, {
        placed: n,
        meta: { edges: edges.map((edge) => edge.id.replace("edge-", "")), points },
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Scatter points in the plane and connect any two that are closer than a fixed radius. Unlike an Erdos-Renyi graph, edges are not independent: nearby vertices share neighbors and the graph has genuine geometry. Varying r moves the model from isolated points through a connected regime to a dense blob.",
        invariants: [
            "Every edge connects two points at Euclidean distance at most r.",
            "The graph is undirected and has no self-loops or repeated edges.",
            "The same seed, n, and radius reproduce the same points and edges.",
        ],
        correctness:
            "All n(n-1)/2 unordered pairs are examined exactly once, and an edge is added precisely when the computed Euclidean distance does not exceed r. This is exactly the definition of the geometric graph on the sampled point set, so the produced edge set is correct. The pseudo-random stream is deterministic given the seed, so the points are reproducible.",
        complexityRationale:
            "Placing n points costs O(n), and the double loop tests every pair once, each test O(1), for O(n^2) time. Storing points and at most n(n-1)/2 edges costs O(n + m) space.",
        uses: [
            "Modeling wireless ad hoc and sensor networks",
            "Spatial clustering and continuum percolation",
            "Benchmarks with locality structure for graph algorithms",
            "Testing connectivity thresholds in random geometric graphs",
        ],
        references: [
            "E. N. Gilbert, Random plane networks, 1961",
            "M. Penrose, Random Geometric Graphs, 2003",
            "P. Gupta and P. R. Kumar, Critical power for asymptotic connectivity, 1998",
        ],
        workedExample:
            "With four points at the corners of a small square of side 0.4 and r = 0.5, every side has length 0.4 and is included, while the diagonals have length about 0.566 and are excluded, producing a 4-cycle. Lowering r below 0.4 removes the sides too and leaves four isolated vertices.",
    },
    id: "random-geometric-graph",
    name: "Random Geometric Graph",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n + m)" },
    defaultInput: { n: 8, radius: 0.35, seed: 7 },
    visualType: "graph",
    run,
    pseudocode: [
        "choose n points in the unit square with a seeded generator",
        "place the next point and record its coordinates",
        "for each earlier point j, consider the pair (j, i)",
        "compute the Euclidean distance d(i, j)",
        "if d(i, j) ≤ radius, add the edge i–j",
        "done: report the geometric graph",
    ],
};

export default module;
