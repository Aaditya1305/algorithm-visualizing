/**
 * mauchly-sphericity-test.ts - Mauchly's Test of Sphericity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Repeated-measures designs assume the variances of the differences between
 * conditions are equal, which is called sphericity. Mauchly's test measures
 * how far a covariance matrix is from a scaled identity. It takes the ratio of
 * the covariance determinant to the determinant a perfectly spherical matrix
 * with the same average variance would have, then turns that ratio into an
 * approximate chi-square statistic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p^2 + p^3) for n rows and p variables
 *   Space: O(p^2) for the covariance matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The p by p covariance matrix is drawn one cell per entry.
 *   - The diagonal is highlighted while the trace is read.
 *   - meta carries the determinant, trace, W, correction, chi-square, and df.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Determinant by Gaussian elimination with partial pivoting. */
function determinant(matrix: number[][]): number {
    const n = matrix.length;
    const a = matrix.map((row) => row.slice());
    let det = 1;
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const pivotValue = a[pivot]?.[col] ?? 0;
        if (Math.abs(pivotValue) < 1e-12) {
            return 0;
        }
        if (pivot !== col) {
            const tmp = a[pivot] as number[];
            a[pivot] = a[col] as number[];
            a[col] = tmp;
            det = -det;
        }
        const diagonal = a[col]?.[col] ?? 0;
        det *= diagonal;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            for (let c = col; c < n; c += 1) {
                a[row]![c] = (a[row]?.[c] ?? 0) - factor * (a[col]?.[c] ?? 0);
            }
        }
    }
    return det;
}

/** Draw the covariance matrix, optionally highlighting the diagonal. */
function makeCells(covariance: number[][], revealed: boolean, highlightDiagonal: boolean): VisualEntity[] {
    const p = covariance.length;
    const cells: VisualEntity[] = [];
    for (let row = 0; row < p; row += 1) {
        for (let col = 0; col < p; col += 1) {
            const value = covariance[row]?.[col] ?? 0;
            let state: EntityState = revealed ? "sorted" : "idle";
            if (revealed && highlightDiagonal && row === col) {
                state = "comparing";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: revealed ? value.toFixed(4) : "?",
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value: Number(value.toFixed(6)) },
            });
        }
    }
    return cells;
}

/** The Mauchly sphericity generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { data?: number[][] } | null) ?? {};
    const raw = Array.isArray(task.data) && task.data.length > 1
        ? task.data
        : [
              [1.0, 2.0, 1.5],
              [1.4, 2.2, 1.1],
              [0.8, 1.6, 1.8],
              [2.1, 3.0, 2.4],
              [1.7, 2.4, 1.9],
              [1.2, 2.8, 1.2],
              [0.9, 2.1, 2.0],
              [1.6, 2.6, 1.7],
          ];
    const data = raw.map((row) => row.map((value) => Number(value))).filter((row) => row.length > 0);
    const n = data.length;
    const p = data[0]?.length ?? 1;

    const means: number[] = [];
    for (let col = 0; col < p; col += 1) {
        let sum = 0;
        for (const row of data) {
            sum += row[col] ?? 0;
        }
        means.push(sum / n);
    }

    const covariance: number[][] = Array.from({ length: p }, () => new Array(p).fill(0) as number[]);
    for (let i = 0; i < p; i += 1) {
        for (let j = 0; j < p; j += 1) {
            let sum = 0;
            for (const row of data) {
                sum += ((row[i] ?? 0) - (means[i] ?? 0)) * ((row[j] ?? 0) - (means[j] ?? 0));
            }
            covariance[i]![j] = sum / Math.max(1, n - 1);
        }
    }

    const empty: number[][] = Array.from({ length: p }, () => new Array(p).fill(0) as number[]);
    const det = determinant(covariance);
    const trace = covariance.reduce((sum, row, i) => sum + (row[i] ?? 0), 0);
    const averageVariance = trace / p;
    const denominator = Math.pow(averageVariance, p);
    const rawW = denominator > 0 ? det / denominator : 0;
    const W = Math.min(1, Math.max(0, rawW));
    const factor = (2 * p * p + p + 2) / (6 * p);
    const safeW = Math.max(W, Number.MIN_VALUE);
    const chiSquare = -((n - 1) - factor) * Math.log(safeW);
    const df = Math.max(0, (p * (p - 1)) / 2 - 1);

    const metaAt = (overrides: Record<string, number | boolean> = {}) => ({
        n,
        p,
        rows: p,
        cols: p,
        determinant: det,
        trace,
        averageVariance,
        W,
        factor,
        chiSquare,
        df,
        ...overrides,
    });

    const frames: Array<{ description: string; revealed: boolean; diagonal: boolean; meta: Record<string, number | boolean> }> = [
        {
            description: `Read the ${n} by ${p} data matrix.`,
            revealed: false,
            diagonal: false,
            meta: metaAt({ determinant: 0, trace: 0, averageVariance: 0, W: 0, factor: 0, chiSquare: 0, df: 0 }),
        },
        {
            description: `Center each column by subtracting its mean (${means.map((m) => m.toFixed(3)).join(", ")}).`,
            revealed: false,
            diagonal: false,
            meta: metaAt({ determinant: 0, trace: 0, averageVariance: 0, W: 0, factor: 0, chiSquare: 0, df: 0 }),
        },
        {
            description: `Computed the ${p} by ${p} sample covariance matrix.`,
            revealed: true,
            diagonal: false,
            meta: metaAt({ determinant: 0, trace: 0, averageVariance: 0, W: 0, factor: 0, chiSquare: 0, df: 0 }),
        },
        {
            description: `Determinant of the covariance matrix is ${det.toExponential(4)}.`,
            revealed: true,
            diagonal: false,
            meta: metaAt(),
        },
        {
            description: `Trace is ${trace.toFixed(4)}, so the average variance is ${averageVariance.toFixed(4)}.`,
            revealed: true,
            diagonal: true,
            meta: metaAt(),
        },
        {
            description: `Form W = determinant / average variance^p = ${W.toFixed(6)}.`,
            revealed: true,
            diagonal: false,
            meta: metaAt(),
        },
        {
            description: `Correction factor is (2 p^2 + p + 2) / (6 p) = ${factor.toFixed(4)}.`,
            revealed: true,
            diagonal: false,
            meta: metaAt(),
        },
        {
            description: `Chi-square = -((n - 1) - factor) * ln(W) = ${chiSquare.toFixed(4)}.`,
            revealed: true,
            diagonal: false,
            meta: metaAt(),
        },
        {
            description: `Done: W = ${W.toFixed(6)}, chi-square ${chiSquare.toFixed(4)} with ${df} degrees of freedom.`,
            revealed: true,
            diagonal: false,
            meta: metaAt({ done: true }),
        },
    ];

    for (let step = 0; step < frames.length; step += 1) {
        const frame = frames[step] as (typeof frames)[number];
        yield {
            stepNumber: step,
            entities: makeCells(frame.revealed ? covariance : empty, frame.revealed, frame.diagonal),
            edges: [],
            description: frame.description,
            codeLineNumber: step,
            layout: "matrix",
            meta: frame.meta,
        };
    }
}

/** The Mauchly sphericity module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When the same subjects are measured several times, the analysis is easiest if the conditions differ by the same amount of noise in every direction. Sphericity is exactly that: the covariance of the conditions is a scaled identity. Mauchly's test compares the actual covariance volume to the volume a spherical covariance with the same average variance would have.",
        invariants: [
            "W is one for a perfectly spherical covariance and shrinks as the covariance becomes elongated.",
            "W lies between zero and one because the geometric mean of the eigenvalues is at most their arithmetic mean.",
            "The approximate chi-square uses the same W and grows more negative in log W as W falls.",
        ],
        correctness:
            "For multivariate normal data the eigenvalues of the covariance are proportional to the variances along the principal axes. Their product over their mean to the p is the ratio of the actual generalized variance to the spherical one. Box showed that minus a scaled log of that ratio is asymptotically chi-square with p(p-1)/2 - 1 degrees of freedom, where the scale corrects for the finite sample size. A small W therefore indicates a departure from sphericity.",
        complexityRationale:
            "Forming the covariance costs n times p squared, and the determinant costs p cubed. Only the p by p covariance is stored.",
        uses: [
            "Checking assumptions before a repeated-measures ANOVA",
            "Validating compound symmetry in mixed models",
            "Deciding whether to apply a Greenhouse-Geisser correction",
        ],
        references: [
            "Mauchly, Significance Test for Sphericity of a Normal n-Variate Distribution, 1940",
            "Box, A General Distribution Theory for a Class of Likelihood Criteria, 1949",
        ],
        workedExample:
            "For a covariance matrix with eigenvalues 4, 2, and 1, the determinant is 8 and the average variance is 7/3, so W is 8 divided by (7/3)^3, about 0.70. With eight subjects and three variables the correction factor is 1.28, so the chi-square statistic is about -5.72 times the log of 0.70, near 2.04.",
    },
    id: "mauchly-sphericity-test",
    name: "Mauchly's Sphericity Test",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2 + p^3)", space: "O(p^2)" },
    defaultInput: {
        data: [
            [1.0, 2.0, 1.5],
            [1.4, 2.2, 1.1],
            [0.8, 1.6, 1.8],
            [2.1, 3.0, 2.4],
            [1.7, 2.4, 1.9],
            [1.2, 2.8, 1.2],
            [0.9, 2.1, 2.0],
            [1.6, 2.6, 1.7],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read the n by p data matrix",
        "center each column by subtracting its mean",
        "compute the p by p sample covariance matrix S",
        "take the determinant of S",
        "divide the trace of S by p and raise it to the p",
        "form the ratio W = determinant over that power",
        "apply the correction factor (2p^2 + p + 2) / (6p)",
        "compute chi-square = -((n - 1) - factor) * ln(W)",
        "done: report W, chi-square, and p(p - 1) / 2 - 1 degrees of freedom",
    ],
};

export default module;
