/**
 * distance-correlation.ts - Distance Correlation
 *
 * Distance correlation detects dependence, linear or not, between two
 * variables of any dimension. It double-centers the pairwise distance
 * matrices of each variable and compares their covariance with the product of
 * their variances, giving a statistic in zero to one that is zero exactly
 * when the variables are independent.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function distanceMatrix(values: number[]): Matrix {
    return values.map((a) => values.map((b) => Math.abs(a - b)));
}

function rowMeans(matrix: Matrix): number[] {
    return matrix.map((row) => row.reduce((a, b) => a + b, 0) / Math.max(1, row.length));
}

function columnMeans(matrix: Matrix): number[] {
    const cols = matrix[0]?.length ?? 0;
    const means = new Array<number>(cols).fill(0);
    for (const row of matrix) {
        for (let j = 0; j < cols; j += 1) means[j] = (means[j] ?? 0) + (row[j] ?? 0);
    }
    return means.map((m) => m / Math.max(1, matrix.length));
}

function doubleCenter(matrix: Matrix): Matrix {
    const rows = rowMeans(matrix);
    const cols = columnMeans(matrix);
    const grand = rows.reduce((a, b) => a + b, 0) / Math.max(1, rows.length);
    return matrix.map((row, i) => row.map((value, j) => value - (rows[i] ?? 0) - (cols[j] ?? 0) + grand));
}

function averageProduct(a: Matrix, b: Matrix): number {
    const n = a.length;
    let total = 0;
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) total += (a[i]?.[j] ?? 0) * (b[i]?.[j] ?? 0);
    }
    return total / Math.max(1, n * n);
}

function cleanPaired(value: unknown, fallback: number[]): number[] {
    if (!Array.isArray(value) || value.length === 0) return [...fallback];
    return value.map((v) => Number(v) || 0).slice(0, 30);
}

function makeNodes(x: number[], y: number[], active: number, done: boolean): VisualEntity[] {
    return x.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "active";
        else state = "comparing";
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: `P${index}`,
            value: `(${value.toFixed(2)}, ${(y[index] ?? 0).toFixed(2)})`,
            state,
            x: value,
            y: y[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number[]; y?: number[] } | null) ?? {};
    const rawX = cleanPaired(task.x, [-2, -1, 0, 1, 2, 3]);
    const rawY = cleanPaired(task.y, [4, 1, 0, 1, 4, 9]);
    const n = Math.min(rawX.length, rawY.length);
    const x = rawX.slice(0, n);
    const y = rawY.slice(0, n);
    let step = 0;

    const a = distanceMatrix(x);
    const b = distanceMatrix(y);
    const centerA = doubleCenter(a);
    const centerB = doubleCenter(b);
    const product = centerA.map((row, i) => row.map((value, j) => value * (centerB[i]?.[j] ?? 0)));
    const dcov2 = averageProduct(centerA, centerB);
    const dvarX = averageProduct(centerA, centerA);
    const dvarY = averageProduct(centerB, centerB);
    const denominator = Math.sqrt(Math.max(0, dvarX * dvarY));
    const dcor = denominator > 1e-12 ? Math.sqrt(Math.max(0, dcov2) / denominator) : 0;

    const emit = (active: number, line: number, phase: string, description: string, extra: Record<string, number | string | boolean | Matrix>): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(x, y, active, phase === "done"),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                n,
                rows: n,
                cols: n,
                x: [...x],
                y: [...y],
                a,
                b,
                centerA,
                centerB,
                product,
                dcov2,
                dvarX,
                dvarY,
                dcor,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(-1, 0, "init", `Initialize ${n} paired observations.`, {});
    yield emit(-1, 1, "x-distances", `Pairwise absolute x distances form the matrix a.`, {});
    yield emit(-1, 2, "y-distances", `Pairwise absolute y distances form the matrix b.`, {});
    yield emit(-1, 3, "center-a", `Double-center a by subtracting row, column, and grand means.`, {});
    yield emit(-1, 4, "center-b", `Double-center b the same way.`, {});
    yield emit(-1, 5, "covariance", `Distance covariance squared is the average of A times B: ${dcov2.toFixed(6)}.`, {});
    yield emit(-1, 6, "variances", `Distance variances are ${dvarX.toFixed(6)} and ${dvarY.toFixed(6)}.`, {});
    yield emit(-1, 7, "done", `Done: distance correlation ${dcor.toFixed(6)}.`, {});
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Pearson correlation only sees straight-line relationships. Distance correlation replaces each value with its distances to all other values, centers those distance matrices, and asks whether large x-distances line up with large y-distances. If they do, the variables are dependent even when the relationship is curved.",
        invariants: [
            "Both centered distance matrices have zero row and column means.",
            "The distance variances are nonnegative averages of squares.",
            "The distance correlation lies between zero and one.",
        ],
        correctness:
            "For independent variables the expected product of the centered distance matrices is zero, while for dependent variables it is positive, so the distance covariance is zero exactly under independence in the population. Dividing by the geometric mean of the two distance variances normalizes the statistic to the unit interval. The finite-sample estimate is a V-statistic, so it inherits the same interpretation up to sampling error.",
        complexityRationale:
            "Building each distance matrix takes O(n^2) pairs, centering scans O(n^2) entries, and the products do the same. The total is O(n^2) time and O(n^2) space for the stored matrices.",
        uses: [
            "Detecting nonlinear dependence in feature screening",
            "Testing independence between high-dimensional samples",
            "Comparing representations in machine learning",
        ],
        references: [
            "Szekely, Rizzo and Bakirov, Measuring and Testing Dependence by Correlation of Distances, 2007",
            "Szekely and Rizzo, Brownian Distance Covariance, 2009",
        ],
        workedExample:
            "For x equal to -2, -1, 0, 1, 2 and y equal to x squared, the x distances grow linearly with the gap while the y distances grow faster for far pairs. The centered products stay mostly positive, so the distance correlation is large even though Pearson correlation on these points is zero.",
    },
    id: "distance-correlation",
    name: "Distance Correlation",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: {
        x: [-2, -1, 0, 1, 2, 3],
        y: [4, 1, 0, 1, 4, 9],
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the paired sample",
        "compute the pairwise x distances a",
        "compute the pairwise y distances b",
        "double-center a into A",
        "double-center b into B",
        "accumulate the distance covariance from A times B",
        "accumulate the distance variances from A squared and B squared",
        "combine them into the distance correlation",
    ],
};

export default module;
