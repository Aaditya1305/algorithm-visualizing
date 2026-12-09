/**
 * hodrick-prescott-filter.ts - Hodrick-Prescott Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hodrick-Prescott filter splits a series y into a smooth trend tau and a
 * cycle c = y - tau by minimizing
 *
 *   sum (y_t - tau_t)^2 + lambda * sum ((tau_{t+1} - tau_t) - (tau_t - tau_{t-1}))^2.
 *
 * The first term keeps the trend close to the data; the second penalizes
 * curvature, so larger lambda gives a straighter trend. The first-order
 * conditions are the linear system (I + lambda K^T K) tau = y, where K is the
 * second-difference operator. The system is solved here by Gaussian
 * elimination with partial pivoting.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^3) for a dense solve of T equations
 *   Space: O(T^2) for the system matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are the observations and, once solved, the trend values.
 *   - Edges connect consecutive trend nodes into the trend line.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface HodrickPrescottInput {
    series?: number[];
    lambda?: number;
}

/** Second-difference operator K, of shape (T - 2) by T. */
function secondDifference(t: number): number[][] {
    const rows = Math.max(0, t - 2);
    const k: number[][] = Array.from({ length: rows }, () => new Array<number>(t).fill(0));
    for (let i = 0; i < rows; i += 1) {
        k[i]![i] = 1;
        k[i]![i + 1] = -2;
        k[i]![i + 2] = 1;
    }
    return k;
}

/** Matrix product of the transpose of k with k. */
function penaltyMatrix(k: number[][]): number[][] {
    const t = k[0]?.length ?? 0;
    const out: number[][] = Array.from({ length: t }, () => new Array<number>(t).fill(0));
    for (let i = 0; i < k.length; i += 1) {
        for (let a = 0; a < t; a += 1) {
            for (let b = 0; b < t; b += 1) {
                out[a]![b] = (out[a]?.[b] ?? 0) + (k[i]?.[a] ?? 0) * (k[i]?.[b] ?? 0);
            }
        }
    }
    return out;
}

/** Dense Gaussian elimination with partial pivoting. */
function solveLinear(a: number[][], b: number[]): number[] {
    const n = b.length;
    const m: number[][] = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
        }
        if (pivot !== col) {
            const tmp = m[col]!;
            m[col] = m[pivot]!;
            m[pivot] = tmp;
        }
        const pv = m[col]![col]!;
        if (Math.abs(pv) < 1e-15) continue;
        for (let r = col + 1; r < n; r += 1) {
            const factor = m[r]![col]! / pv;
            if (factor === 0) continue;
            for (let c = col; c <= n; c += 1) {
                m[r]![c] = m[r]![c]! - factor * m[col]![c]!;
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let i = n - 1; i >= 0; i -= 1) {
        let sum = m[i]![n]!;
        for (let j = i + 1; j < n; j += 1) sum -= m[i]![j]! * (x[j] ?? 0);
        x[i] = Math.abs(m[i]![i]!) < 1e-15 ? 0 : sum / m[i]![i]!;
    }
    return x;
}

function makeEntities(series: number[], trend: number[] | null): VisualEntity[] {
    const entities: VisualEntity[] = series.map((value, t) => ({
        id: `obs-${t}`,
        type: "node",
        label: value.toFixed(2),
        value,
        state: "visited",
        x: t,
        y: value,
        width: 0,
        height: 0,
        metadata: { index: t },
    }));
    if (trend) {
        trend.forEach((value, t) => {
            entities.push({
                id: `trend-${t}`,
                type: "node",
                label: value.toFixed(2),
                value,
                state: "sorted",
                x: t,
                y: value,
                width: 0,
                height: 0,
                metadata: { index: t, trend: true },
            });
        });
    }
    return entities;
}

function trendEdges(trend: number[] | null): VisualEdge[] {
    if (!trend) return [];
    const edges: VisualEdge[] = [];
    for (let t = 0; t + 1 < trend.length; t += 1) {
        edges.push({
            id: `trend-edge-${t}`,
            sourceId: `trend-${t}`,
            targetId: `trend-${t + 1}`,
            label: "",
            state: "path",
            directed: false,
        });
    }
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HodrickPrescottInput | null) ?? {};
    const series = Array.isArray(task.series) && task.series.length >= 3
        ? task.series.map(Number)
        : [1.0, 2.0, 1.5, 3.0, 2.7, 4.2, 3.8, 5.1];
    const lambda = typeof task.lambda === "number" ? Math.max(0, task.lambda) : 100;
    const t = series.length;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(series, null),
        edges: [],
        description: `Hodrick-Prescott filter on ${t} observations with lambda = ${lambda}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { length: t, lambda, series },
    };
    step += 1;

    const k = secondDifference(t);
    yield {
        stepNumber: step,
        entities: makeEntities(series, null),
        edges: [],
        description: `Built the second-difference operator K with ${k.length} rows and ${t} columns.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { length: t, lambda, kRows: k.length, kCols: t },
    };
    step += 1;

    const ktk = penaltyMatrix(k);
    yield {
        stepNumber: step,
        entities: makeEntities(series, null),
        edges: [],
        description: "Formed the penalty matrix K^T K, which is banded and positive semidefinite.",
        codeLineNumber: 2,
        layout: "point",
        meta: { length: t, lambda, ktk },
    };
    step += 1;

    const system = ktk.map((row, i) => row.map((value, j) => (i === j ? 1 : 0) + lambda * value));
    yield {
        stepNumber: step,
        entities: makeEntities(series, null),
        edges: [],
        description: "Assembled the symmetric positive definite system (I + lambda K^T K) tau = y.",
        codeLineNumber: 3,
        layout: "point",
        meta: { length: t, lambda, system },
    };
    step += 1;

    const trend = solveLinear(system, series);
    yield {
        stepNumber: step,
        entities: makeEntities(series, trend),
        edges: trendEdges(trend),
        description: "Solved the system by Gaussian elimination with partial pivoting.",
        codeLineNumber: 4,
        layout: "point",
        meta: { length: t, lambda, trend },
    };
    step += 1;

    const cycle = series.map((value, i) => value - (trend[i] ?? 0));
    yield {
        stepNumber: step,
        entities: makeEntities(series, trend),
        edges: trendEdges(trend),
        description: `Cycle = y - tau; its entries sum to ${cycle.reduce((s, v) => s + v, 0).toFixed(3)} (near zero).`,
        codeLineNumber: 5,
        layout: "point",
        meta: { length: t, lambda, trend, cycle },
    };
    step += 1;

    const cycleSS = cycle.reduce((sum, value) => sum + value * value, 0);
    let roughness = 0;
    for (let i = 0; i + 2 < t; i += 1) {
        const second = (trend[i + 2] ?? 0) - 2 * (trend[i + 1] ?? 0) + (trend[i] ?? 0);
        roughness += second * second;
    }
    yield {
        stepNumber: step,
        entities: makeEntities(series, trend),
        edges: trendEdges(trend),
        description: `Cycle sum of squares ${cycleSS.toFixed(4)}, trend roughness ${roughness.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { length: t, lambda, trend, cycle, cycleSS, roughness },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(series, trend),
        edges: trendEdges(trend),
        description: `Done: trend solved with residual ${cycleSS.toFixed(4)} and roughness ${roughness.toFixed(6)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { length: t, lambda, trend, cycle, cycleSS, roughness, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A time series mixes a slow-moving level with faster fluctuations. The HP filter asks for the smoothest curve that still stays close to the data, trading the two goals with lambda. With lambda near zero the trend chases every point; with lambda huge the trend becomes almost a straight line and the cycle absorbs everything else.",
        invariants: [
            "The cycle is exactly y minus the trend.",
            "The cycle sums to zero, because the penalty's null space contains constant vectors.",
            "The solved trend satisfies the normal equations (I + lambda K^T K) tau = y.",
        ],
        correctness:
            "The objective is a strictly convex quadratic in tau whenever lambda is non-negative, since I + lambda K^T K is positive definite. Its unique minimizer solves the normal equations, which is exactly the linear system assembled. Summing the normal equations gives sum(tau - y) = -lambda sum(K^T K tau) = 0, because each row of K sums to zero, so the cycle has zero mean. The test checks these identities and optimality against perturbations.",
        complexityRationale:
            "Assembling K^T K and the dense system is O(T^2) work, and Gaussian elimination is O(T^3) time and O(T^2) space. The banded structure could be exploited for large T but is not needed here.",
        uses: [
            "Business-cycle decomposition in macroeconomics",
            "Baseline detrending before forecasting",
            "Extracting a smooth level from noisy sensor data",
        ],
        references: [
            "Hodrick and Prescott, Postwar U.S. Business Cycles: An Empirical Investigation, 1997",
            "Ravn and Uhlig, On adjusting the Hodrick-Prescott filter for the frequency of observations, 2002",
        ],
        workedExample:
            "For the constant series [2, 2, 2, 2] and any lambda, the trend is [2, 2, 2, 2] and the cycle is zero. For [0, 1, 0, 1] with a large lambda the trend flattens toward 0.5 and the cycle alternates around it.",
    },
    id: "hodrick-prescott-filter",
    name: "Hodrick-Prescott Filter",
    category: "statistics-probability",
    complexity: { time: "O(T^3)", space: "O(T^2)" },
    defaultInput: { series: [1.0, 2.0, 1.5, 3.0, 2.7, 4.2, 3.8, 5.1], lambda: 100 },
    visualType: "point",
    run,
    pseudocode: [
        "read the time series and the smoothing weight lambda",
        "construct the second-difference operator K",
        "form the penalty matrix K^T K",
        "assemble the linear system (I + lambda K^T K) tau = y",
        "solve the system for the trend tau",
        "compute the cycle as y minus tau",
        "measure the cycle sum of squares and the trend roughness",
        "done: report the trend and the cycle diagnostics",
    ],
};

export default module;
