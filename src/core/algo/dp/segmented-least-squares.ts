/**
 * segmented-least-squares.ts – Segmented Least Squares
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given points sorted by x and a per-segment penalty c, split the points into
 * consecutive segments so that the total cost
 *
 *   sum over segments (c + squared error of the best line through the segment)
 *
 * is minimal. The DP over prefixes is:
 *
 *   dp[j] = min over i < j of dp[i] + c + sse(i, j)
 *
 * where sse(i, j) is the residual sum of squares of the least-squares line
 * through points i .. j-1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) with prefix sums, O(n^3) when each sse is recomputed naively
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points of the candidate segment are YELLOW (comparing).
 *   - The best segment ending at the current prefix is GREEN (path).
 *   - Chosen segments stay GREEN during backtracking.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 2],
    [2, 2.4],
    [3, 3],
    [4, 5],
    [5, 5.2],
];

function pointNode(index: number, point: Pt, state: EntityState): VisualEntity {
    return {
        id: `p-${index}`,
        type: "node",
        label: String(index),
        value: [point[0], point[1]],
        state,
        x: point[0] * 40,
        y: -point[1] * 40,
        width: 0,
        height: 0,
        metadata: { index },
    };
}

function segmentEdges(from: number, to: number, state: EntityState) {
    const edges = [];
    for (let k = from; k < to - 1; k += 1) {
        edges.push({
            id: `seg-${k}-${k + 1}`,
            sourceId: `p-${k}`,
            targetId: `p-${k + 1}`,
            label: "",
            state,
            directed: false,
        });
    }
    return edges;
}

/** Residual sum of squares of the best line through points[from, to). */
function squaredError(points: Pt[], from: number, to: number): number {
    const count = to - from;
    if (count <= 1) {
        return 0;
    }
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let k = from; k < to; k += 1) {
        const [x, y] = points[k] ?? [0, 0];
        sx += x;
        sy += y;
        sxx += x * x;
        sxy += x * y;
    }
    const den = count * sxx - sx * sx;
    if (Math.abs(den) < 1e-12) {
        const meanX = sx / count;
        let error = 0;
        for (let k = from; k < to; k += 1) {
            const x = points[k]?.[0] ?? 0;
            error += (x - meanX) ** 2;
        }
        return error;
    }
    const slope = (count * sxy - sx * sy) / den;
    const intercept = (sy - slope * sx) / count;
    let error = 0;
    for (let k = from; k < to; k += 1) {
        const [x, y] = points[k] ?? [0, 0];
        error += (y - (slope * x + intercept)) ** 2;
    }
    return error;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; penalty?: number } | null) ?? {};
    const points = task.points ?? DEFAULT_POINTS;
    const penalty = typeof task.penalty === "number" ? task.penalty : 2;
    const n = points.length;

    const states = new Map<string, EntityState>();
    const entities = (): VisualEntity[] =>
        points.map((point, index) => pointNode(index, point, states.get(`p-${index}`) ?? "unvisited"));

    const dp = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    const start = new Array<number>(n + 1).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Segmented least squares over ${n} points with penalty ${penalty}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { dp: [...dp], penalty },
    };
    step += 1;

    for (let j = 1; j <= n; j += 1) {
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Prefix ${j}: choose where its last segment starts.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { prefix: j },
        };
        step += 1;

        dp[j] = Number.POSITIVE_INFINITY;
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Reset dp[${j}] to infinity.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { prefix: j, dp: [...dp] },
        };
        step += 1;

        for (let i = 0; i < j; i += 1) {
            states.clear();
            for (let k = i; k < j; k += 1) {
                states.set(`p-${k}`, "comparing");
            }
            yield {
                stepNumber: step,
                entities: entities(),
                edges: segmentEdges(i, j, "comparing"),
                description: `Try the last segment from point ${i} to point ${j - 1}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { i, j },
            };
            step += 1;

            const sse = squaredError(points, i, j);
            const candidate = (dp[i] ?? 0) + penalty + sse;
            yield {
                stepNumber: step,
                entities: entities(),
                edges: segmentEdges(i, j, "comparing"),
                description: `Cost = dp[${i}] + ${penalty} + sse ${sse.toFixed(2)} = ${candidate.toFixed(2)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { i, j, sse, candidate },
            };
            step += 1;

            if (candidate < dp[j]) {
                dp[j] = candidate;
                start[j] = i;
                yield {
                    stepNumber: step,
                    entities: entities(),
                    edges: segmentEdges(i, j, "path"),
                    description: `New best for prefix ${j}: start at ${i}, cost ${candidate.toFixed(2)}.`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: { i, j, dp: [...dp], start: [...start] },
                };
                step += 1;
            }
        }
    }

    const chosen: Array<[number, number]> = [];
    for (let j = n; j > 0; j = start[j] ?? 0) {
        chosen.push([start[j] ?? 0, j]);
    }
    chosen.reverse();

    for (const [from, to] of chosen) {
        states.clear();
        for (let k = from; k < to; k += 1) {
            states.set(`p-${k}`, "sorted");
        }
        yield {
            stepNumber: step,
            entities: entities(),
            edges: segmentEdges(from, to, "path"),
            description: `Keep segment ${from}..${to - 1}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { from, to },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities(),
        edges: chosen.flatMap(([from, to]) => segmentEdges(from, to, "path")),
        description: `Minimum penalized fit = ${dp[n]}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { answer: dp[n], segments: chosen },
    };
}

const module: AlgorithmModule = {
    id: "segmented-least-squares",
    name: "Segmented Least Squares",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { points: DEFAULT_POINTS, penalty: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "set dp[0] <- 0",
        "for j from 1 to n:",
        "  dp[j] <- infinity",
        "  for i from 0 to j-1:",
        "    sse <- squared error of the best line through points i..j-1",
        "    if dp[i] + c + sse < dp[j]: dp[j] <- dp[i] + c + sse and start[j] <- i",
        "backtrack from n through start to recover the chosen segments",
        "done: dp[n] is the minimum penalized fit",
    ],
    education: {
        intuition:
            "Instead of fitting one line to all points, allow several line segments and charge a fixed penalty for each extra segment. The optimal solution for a prefix ends with one final segment, so trying every possible start of that segment and adding the already-solved prefix gives the recurrence.",
        invariants: [
            "dp[j] is the minimum cost for the first j points.",
            "start[j] records the beginning of the last segment in an optimal prefix j.",
            "Every segment cost includes the same penalty c plus its residual error.",
        ],
        correctness:
            "Consider an optimal partition of the first j points. Its last segment covers some i..j-1, and the part before i must itself be optimal for i, otherwise swapping in a cheaper partition would improve the whole. The recurrence tries every i, so it finds that optimum. Induction on j proves dp correct, and following start reconstructs the partition.",
        complexityRationale:
            "There are O(n^2) pairs (i, j). Computing each residual sum naively scans the segment, giving O(n^3); prefix sums of x, y, x^2, and xy reduce each to O(1) and the total to O(n^2). The dp and start arrays use O(n) space.",
        uses: [
            "Piecewise linear regression and trend segmentation",
            "Detecting regime changes in time series",
            "Simplifying noisy trajectories before further geometry processing",
        ],
        references: [
            "Kleinberg and Tardos, Algorithm Design, Chapter 6",
            "Bellman, Dynamic Programming, 1957",
        ],
        workedExample:
            "For six points that nearly follow two lines and a penalty of 2, the DP prefers two segments: a cheap fit on the first group and another on the second, because one global line would leave much larger residuals.",
    },
};

export default module;
