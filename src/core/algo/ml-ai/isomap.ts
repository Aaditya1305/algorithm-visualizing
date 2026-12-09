/**
 * isomap.ts - Isomap Manifold Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Isomap recovers a low-dimensional embedding of points that lie on a curved
 * manifold. Euclidean distance across the ambient space would cut through the
 * manifold, so Isomap measures distance *along* it:
 *
 *   1. Connect each point to its k nearest neighbors (a k-NN graph).
 *   2. Estimate geodesic distances with all-pairs shortest paths.
 *   3. Apply classical multidimensional scaling: double-center the squared
 *      distance matrix to get the Gram matrix B, then take its leading
 *      eigenpair by power iteration.
 *
 * The first coordinate is sqrt(lambda) times the leading eigenvector, so it
 * preserves the intrinsic geometry that the raw coordinates hide.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for Floyd-Warshall plus O(n^2) per power iteration
 *   Space: O(n^2) for the distance and Gram matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Every point is a node at its original coordinates during graph phase.
 *   - k-NN edges are drawn as they are discovered.
 *   - The final frame places each node at its one-dimensional embedding.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface IsomapInput {
    points?: Point[];
    neighbors?: number;
    iterations?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const scale = (value: number): number => value * 28 + 160;

function makeNodes(positions: Point[], states: EntityState[]): VisualEntity[] {
    return positions.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: states[index] ?? "idle",
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Isomap generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IsomapInput | null) ?? {};
    const points: Point[] = Array.isArray(task.points)
        ? task.points.map((point) => [Number(point[0]), Number(point[1])] as Point)
        : Array.from({ length: 12 }, (_unused, i) => {
              const t = (4 * Math.PI * i) / 11;
              return [t, 1.5 * Math.sin(t)] as Point;
          });
    const n = points.length;
    const neighbors = Math.min(n - 1, Math.max(1, Math.floor(Number(task.neighbors ?? 3)) || 3));
    const iterations = Math.min(200, Math.max(5, Math.floor(Number(task.iterations ?? 60)) || 60));
    const seed = Math.floor(Number(task.seed ?? 5)) || 5;
    const rng = makeRng(seed);
    const original: Point[] = points.map(([x, y]) => [scale(x), 140 - scale(y) + 160]);
    const idle: EntityState[] = points.map(() => "idle");

    const base = { n, neighbors, iterations, seed };

    yield {
        stepNumber: 0,
        entities: makeNodes(original, idle),
        edges: [],
        description: `Read ${n} points and plan a ${neighbors}-nearest-neighbor graph.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, phase: "read" },
    };

    const neighborList: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const origin = points[i] ?? [0, 0];
        const ranked = points
            .map((point, j) => ({ j, d: Math.hypot(point[0] - origin[0], point[1] - origin[1]) }))
            .filter((entry) => entry.j !== i)
            .sort((a, b) => a.d - b.d || a.j - b.j);
        neighborList.push(ranked.slice(0, neighbors).map((entry) => entry.j));
    }

    const weights = new Map<string, number>();
    const key = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);
    for (let i = 0; i < n; i += 1) {
        for (const j of neighborList[i] ?? []) {
            const pair = key(i, j);
            if (!weights.has(pair)) {
                const a = points[i] ?? [0, 0];
                const b = points[j] ?? [0, 0];
                weights.set(pair, Math.hypot(a[0] - b[0], a[1] - b[1]));
            }
        }
    }

    const shownEdges: VisualEdge[] = [];
    const shownKeys = new Set<string>();
    for (let i = 0; i < n; i += 1) {
        for (const j of neighborList[i] ?? []) {
            const pair = key(i, j);
            if (!shownKeys.has(pair)) {
                shownKeys.add(pair);
                shownEdges.push({
                    id: `edge-${pair}`,
                    sourceId: `p-${Math.min(i, j)}`,
                    targetId: `p-${Math.max(i, j)}`,
                    label: (weights.get(pair) ?? 0).toFixed(2),
                    state: "path",
                    directed: false,
                });
            }
        }
        const states: EntityState[] = points.map((_unused, index) =>
            index === i ? "comparing" : index < i ? "visited" : "idle",
        );
        yield {
            stepNumber: 1 + i,
            entities: makeNodes(original, states),
            edges: shownEdges.map((edge) => ({ ...edge })),
            description: `Connected point ${i} to its ${neighbors} nearest neighbors; ${shownEdges.length} edges so far.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { ...base, phase: "graph", current: i, edges: shownEdges.length },
        };
    }
    let step = 1 + n;

    const dist: number[][] = Array.from({ length: n }, (_unused, i) =>
        Array.from({ length: n }, (_unused2, j) => (i === j ? 0 : Infinity)),
    );
    for (const [pair, weight] of weights) {
        const [a, b] = pair.split("-").map(Number);
        if (a !== undefined && b !== undefined) {
            dist[a]![b] = Math.min(dist[a]?.[b] ?? Infinity, weight);
            dist[b]![a] = Math.min(dist[b]?.[a] ?? Infinity, weight);
        }
    }

    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const through = (dist[i]?.[k] ?? Infinity) + (dist[k]?.[j] ?? Infinity);
                if (through < (dist[i]?.[j] ?? Infinity)) dist[i]![j] = through;
            }
        }
        yield {
            stepNumber: step,
            entities: makeNodes(original, points.map((_unused, index) => (index === k ? "pivot" : "idle"))),
            edges: shownEdges.map((edge) => ({ ...edge })),
            description: `Shortest paths using point ${k} as intermediate vertex.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ...base, phase: "geodesic", intermediate: k },
        };
        step += 1;
    }

    // Guard for a disconnected graph: replace unreachable entries by a large
    // finite distance so the double centering stays defined.
    const finite = dist.flat().filter((value) => Number.isFinite(value));
    const cap = (Math.max(...finite, 0) || 1) * 1.5;
    const geodesic = dist.map((row) => row.map((value) => (Number.isFinite(value) ? value : cap)));

    const squared = geodesic.map((row) => row.map((value) => value * value));
    const rowMean = squared.map((row) => row.reduce((sum, value) => sum + value, 0) / (n || 1));
    const grandMean = rowMean.reduce((sum, value) => sum + value, 0) / (n || 1);
    const gram = squared.map((row, i) => row.map((value, j) => -0.5 * (value - (rowMean[i] ?? 0) - (rowMean[j] ?? 0) + grandMean)));

    yield {
        stepNumber: step,
        entities: makeNodes(original, idle),
        edges: [],
        description: "Squared the geodesic distances and double-centered them into the Gram matrix B.",
        codeLineNumber: 3,
        layout: "point",
        meta: { ...base, phase: "center" },
    };
    step += 1;

    let vector = Array.from({ length: n }, () => rng() - 0.5);
    const norm0 = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
    vector = vector.map((value) => value / norm0);
    let eigenvalue = 0;
    const trace: number[] = [];
    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const next = gram.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
        eigenvalue = vector.reduce((sum, value, i) => sum + value * (next[i] ?? 0), 0);
        const norm = Math.sqrt(next.reduce((sum, value) => sum + value * value, 0)) || 1;
        vector = next.map((value) => value / norm);
        trace.push(eigenvalue);
        if (iteration % Math.max(1, Math.floor(iterations / 8)) === 0 || iteration === iterations - 1) {
            yield {
                stepNumber: step,
                entities: makeNodes(original, idle),
                edges: [],
                description: `Power iteration ${iteration + 1}: eigenvalue estimate ${eigenvalue.toFixed(6)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { ...base, phase: "eigen", iteration, eigenvalue, trace: trace.slice() },
            };
            step += 1;
        }
    }

    const first = vector.findIndex((value) => Math.abs(value) > 1e-9);
    if (first >= 0 && (vector[first] ?? 0) < 0) {
        vector = vector.map((value) => -value);
    }
    const embedding = vector.map((value) => Math.sqrt(Math.max(0, eigenvalue)) * value);
    const embedded: Point[] = embedding.map((value) => [scale(value), 320]);

    let cross = 0;
    let embeddedSquares = 0;
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const geodesicDistance = geodesic[i]?.[j] ?? 0;
            const embeddedDistance = Math.abs((embedding[i] ?? 0) - (embedding[j] ?? 0));
            pairs.push([geodesicDistance, embeddedDistance]);
            cross += geodesicDistance * embeddedDistance;
            embeddedSquares += embeddedDistance * embeddedDistance;
        }
    }
    const beta = embeddedSquares === 0 ? 1 : cross / embeddedSquares;
    let stressNumerator = 0;
    let stressDenominator = 0;
    for (const [geodesicDistance, embeddedDistance] of pairs) {
        stressNumerator += (geodesicDistance - beta * embeddedDistance) ** 2;
        stressDenominator += geodesicDistance ** 2;
    }
    const stress = Math.sqrt(stressNumerator / (stressDenominator || 1));

    yield {
        stepNumber: step,
        entities: makeNodes(embedded, points.map(() => "sorted")),
        edges: [],
        description: `Scaled the leading eigenvector by sqrt(lambda) to get one-dimensional coordinates.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...base, phase: "embed", eigenvalue, embedding: embedding.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(embedded, points.map(() => "sorted")),
        edges: [],
        description: `Done: eigenvalue ${eigenvalue.toFixed(4)}, normalized stress ${stress.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            ...base,
            phase: "done",
            eigenvalue,
            embedding: embedding.slice(),
            geodesic: geodesic.map((row) => row.slice()),
            gram: gram.map((row) => row.slice()),
            stress,
            trace: trace.slice(),
        },
    };
}

/** The Isomap module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A sheet of paper rolled into a spiral is still flat if you measure along its surface, but straight-line distance in the room cuts across the roll. Isomap first builds a web of nearby points, then measures distance by walking along that web, and finally flattens the resulting distance table as if it were a straight-line geometry. The coordinates it returns describe the sheet, not the spiral.",
        invariants: [
            "Graph distances are never shorter than the direct Euclidean distances they replace.",
            "Floyd-Warshall leaves every shortest-path entry no larger after each intermediate vertex is allowed.",
            "Double centering makes every row and column of the Gram matrix sum to zero.",
        ],
        correctness:
            "On a manifold that is locally flat, the k-NN graph connects nearby points with chords that approximate arc length, so shortest paths approximate geodesic distance. Classical MDS is exact for Euclidean distance matrices: double centering recovers the Gram matrix X X^T whose leading eigenvector gives the best one-dimensional least-squares projection. The test confirms the embedding orders the points along the curve and correlates strongly with the graph distances.",
        complexityRationale:
            "Floyd-Warshall runs three nested loops over n vertices, so O(n^3) time and O(n^2) storage. Power iteration costs one matrix-vector product O(n^2) per step, negligible beside the shortest-path phase.",
        uses: [
            "Nonlinear dimensionality reduction and data visualization",
            "Recovering pose or shape from local measurements",
            "Preprocessing for clustering on curved manifolds",
        ],
        references: [
            "Tenenbaum, de Silva, and Langford, A Global Geometric Framework for Nonlinear Dimensionality Reduction, Science, 2000",
            "Cox and Cox, Multidimensional Scaling, Chapman and Hall, 2001",
        ],
        workedExample:
            "Twelve points sampled from a sine curve in the plane are connected to three neighbors each. Walking along the graph gives distances close to the difference in curve parameter, even where the curve folds back. The leading MDS coordinate increases monotonically with that parameter, unwrapping the curve onto a line.",
    },
    id: "isomap",
    name: "Isomap",
    category: "ml-ai",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { neighbors: 3, iterations: 60, seed: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "read the points and the neighbor count k",
        "connect each point to its k nearest neighbors with Euclidean edge weights",
        "run all-pairs shortest paths on the graph (Floyd-Warshall)",
        "square the distances and double-center them into the Gram matrix B",
        "extract the leading eigenpair of B by power iteration",
        "scale the eigenvector by the square root of its eigenvalue",
        "done: report the one-dimensional embedding",
    ],
};

export default module;
