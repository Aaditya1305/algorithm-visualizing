/**
 * theil-sen-estimator.ts - Theil-Sen Robust Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Theil-Sen estimator fits a line robustly by taking medians instead of
 * least squares. For every pair of points with distinct x it records the slope
 *
 *   s_ij = (y_j - y_i) / (x_j - x_i)
 *
 * and uses the median of all those slopes as the slope estimate. The intercept
 * is the median of the per-point intercepts y_i - slope * x_i. Because a
 * median tolerates up to half the pairs being arbitrary, a few outliers barely
 * move the fit, unlike ordinary least squares.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 log n) for n points (n^2 slopes plus the medians)
 *   Space: O(n^2) for the recorded slopes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Data points are nodes at their coordinates.
 *   - The pair under consideration is highlighted and joined by an edge.
 *   - The final frame adds the two endpoints of the fitted line and its edge.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface TheilSenInput {
    points?: Point[];
}

/** Median of a list, averaging the two middle values for an even length. */
function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[middle] ?? 0;
    return ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** Ordinary least-squares slope, used only for the robustness story. */
function olsSlope(points: Point[]): number {
    const n = points.length;
    const meanX = points.reduce((sum, [x]) => sum + x, 0) / (n || 1);
    const meanY = points.reduce((sum, [, y]) => sum + y, 0) / (n || 1);
    let cross = 0;
    let vx = 0;
    for (const [x, y] of points) {
        cross += (x - meanX) * (y - meanY);
        vx += (x - meanX) ** 2;
    }
    return vx === 0 ? 0 : cross / vx;
}

/** The Theil-Sen generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TheilSenInput | null) ?? {};
    const points: Point[] = Array.isArray(task.points)
        ? task.points.map((point) => [Number(point[0]), Number(point[1])] as Point)
        : [
              [1, 2.1],
              [2, 3.9],
              [3, 6.2],
              [4, 7.8],
              [5, 10.1],
              [6, 12.0],
              [7, 15.5],
              [8, 16.0],
          ];
    const n = points.length;
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const px = (x: number): number => 40 + ((x - minX) / spanX) * 280;
    const py = (y: number): number => 300 - ((y - minY) / spanY) * 240;

    const base = { n };

    const pointEntities = (states: EntityState[]): VisualEntity[] =>
        points.map(([x, y], index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: `(${x}, ${y})`,
            value: [x, y],
            state: states[index] ?? "idle",
            x: px(x),
            y: py(y),
            width: 0,
            height: 0,
            metadata: { index },
        }));

    yield {
        stepNumber: 0,
        entities: pointEntities(points.map(() => "idle")),
        edges: [],
        description: `Read ${n} paired points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, phase: "read" },
    };

    yield {
        stepNumber: 1,
        entities: pointEntities(points.map(() => "idle")),
        edges: [],
        description: "Enumerating every pair with distinct x values.",
        codeLineNumber: 1,
        layout: "point",
        meta: { ...base, phase: "pairs" },
    };

    const slopes: number[] = [];
    const pairEdges: VisualEdge[] = [];
    let step = 2;
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const left = points[i] ?? [0, 0];
            const right = points[j] ?? [0, 0];
            if (left[0] === right[0]) continue;
            const slope = (right[1] - left[1]) / (right[0] - left[0]);
            slopes.push(slope);
            pairEdges.push({
                id: `pair-${i}-${j}`,
                sourceId: `p-${i}`,
                targetId: `p-${j}`,
                label: slope.toFixed(2),
                state: "comparing",
                directed: false,
            });
            const states: EntityState[] = points.map((_unused, index) =>
                index === i || index === j ? "comparing" : "idle",
            );
            yield {
                stepNumber: step,
                entities: pointEntities(states),
                edges: pairEdges.slice(-1),
                description: `Pair (${i}, ${j}) gives slope ${slope.toFixed(4)}; ${slopes.length} slopes recorded.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { ...base, phase: "slopes", pair: [i, j], slope, slopes: slopes.slice() },
            };
            step += 1;
        }
    }

    const slope = median(slopes);
    yield {
        stepNumber: step,
        entities: pointEntities(points.map(() => "visited")),
        edges: [],
        description: `Median of ${slopes.length} pairwise slopes is ${slope.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { ...base, phase: "slope", slope, slopes: slopes.slice() },
    };
    step += 1;

    const intercepts = points.map(([x, y]) => y - slope * x);
    const intercept = median(intercepts);
    yield {
        stepNumber: step,
        entities: pointEntities(points.map(() => "visited")),
        edges: [],
        description: `Median of y_i - slope * x_i is the intercept ${intercept.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { ...base, phase: "intercept", slope, intercept, intercepts: intercepts.slice() },
    };
    step += 1;

    const residuals = points.map(([x, y]) => y - (slope * x + intercept));
    const leftEnd: Point = [minX, slope * minX + intercept];
    const rightEnd: Point = [maxX, slope * maxX + intercept];
    const finalEntities: VisualEntity[] = [
        ...pointEntities(points.map(() => "sorted")),
        {
            id: "line-left",
            type: "node",
            label: "fit",
            value: leftEnd,
            state: "path",
            x: px(leftEnd[0]),
            y: py(leftEnd[1]),
            width: 0,
            height: 0,
            metadata: { endpoint: true },
        },
        {
            id: "line-right",
            type: "node",
            label: "fit",
            value: rightEnd,
            state: "path",
            x: px(rightEnd[0]),
            y: py(rightEnd[1]),
            width: 0,
            height: 0,
            metadata: { endpoint: true },
        },
    ];
    const finalEdges: VisualEdge[] = [
        { id: "fit-line", sourceId: "line-left", targetId: "line-right", label: `y = ${slope.toFixed(2)}x + ${intercept.toFixed(2)}`, state: "path", directed: false },
    ];
    yield {
        stepNumber: step,
        entities: finalEntities,
        edges: finalEdges,
        description: `Done: y = ${slope.toFixed(4)} x + ${intercept.toFixed(4)}; OLS would give slope ${olsSlope(points).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...base, phase: "done", slope, intercept, residuals, olsSlope: olsSlope(points) },
    };
}

/** The Theil-Sen module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Draw a line through every pair of points and write down its slope. Real data produces a cloud of slopes, but the median of that cloud ignores a minority of wild pairs. Two points dragged off by an outlier create only a handful of crazy slopes among many sensible ones, so the median stays where the bulk of the data points.",
        invariants: [
            "The slope is the median of all pairwise slopes, so it changes continuously and robustly with the data.",
            "The intercept is the median of y_i - slope x_i, which is also a median of n values.",
            "Shifting every y by a constant shifts the intercept by the same constant and leaves the slope unchanged.",
        ],
        correctness:
            "For any two points the slope is exact, so the estimator is a median of unbiased quantities when the noise is symmetric. The median has a breakdown point of one half: as long as fewer than half the pairs are corrupted, the estimate stays bounded. The test compares against an independent median-of-slopes computation, checks translation invariance, and shows the estimate moves less than OLS under an outlier.",
        complexityRationale:
            "There are n(n-1)/2 pairs, each costing constant time, and computing two medians costs O(n^2 log n) in the worst case because of sorting. Storing every slope is O(n^2); a selection algorithm could reduce that but the visualization keeps the list.",
        uses: [
            "Robust trend estimation with outliers",
            "Sensor calibration where some readings are wrong",
            "A quick alternative to least squares in exploratory analysis",
        ],
        references: [
            "Theil, A Rank-Invariant Method of Linear and Polynomial Regression Analysis, 1950",
            "Sen, Estimates of the Regression Coefficient Based on Kendall's Tau, 1968",
        ],
        workedExample:
            "Seven points lie close to y = 2x + 1 and one point is pulled far above. Most pairwise slopes cluster near two, so their median is near two, while the least-squares slope is dragged upward by the single outlier. The intercept median then recenters the line through the bulk of the points.",
    },
    id: "theil-sen-estimator",
    name: "Theil-Sen Estimator",
    category: "statistics-probability",
    complexity: { time: "O(n^2 log n)", space: "O(n^2)" },
    defaultInput: {},
    visualType: "point",
    run,
    pseudocode: [
        "read the paired points",
        "for every pair with distinct x",
        "record the slope (y_j - y_i) / (x_j - x_i)",
        "take the median of the recorded slopes",
        "take the median of y_i - slope * x_i as the intercept",
        "done: report the fitted line and residuals",
    ],
};

export default module;
