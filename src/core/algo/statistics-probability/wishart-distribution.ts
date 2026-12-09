/**
 * wishart-distribution.ts - Wishart Sampling by Bartlett Decomposition
 *
 * The Wishart distribution generalizes the chi-square to matrices: it is the
 * distribution of a sum of outer products of multivariate normal vectors. The
 * Bartlett decomposition samples it exactly by filling a lower-triangular
 * matrix with chi-square and normal entries and then forming L A A^T L^T.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

function nextNormal(state: { s: number }): number {
    const u1 = Math.max(1e-12, nextUniform(state));
    const u2 = nextUniform(state);
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function chiSquare(state: { s: number }, df: number): number {
    let total = 0;
    for (let k = 0; k < df; k += 1) {
        const z = nextNormal(state);
        total += z * z;
    }
    return total;
}

function cholesky(matrix: Matrix): Matrix {
    const n = matrix.length;
    const lower: Matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let sum = matrix[i]?.[j] ?? 0;
            for (let k = 0; k < j; k += 1) {
                sum -= (lower[i]?.[k] ?? 0) * (lower[j]?.[k] ?? 0);
            }
            if (i === j) {
                lower[i]![j] = Math.sqrt(Math.max(1e-12, sum));
            } else {
                lower[i]![j] = sum / (lower[j]?.[j] ?? 1);
            }
        }
    }
    return lower;
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const rows = a.length;
    const inner = b.length;
    const cols = b[0]?.length ?? 0;
    return Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) => {
            let total = 0;
            for (let k = 0; k < inner; k += 1) {
                total += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            }
            return total;
        }),
    );
}

function cleanScale(value: unknown, dim: number): Matrix {
    const fallback = [
        [1, 0.3, 0.2],
        [0.3, 1, 0.1],
        [0.2, 0.1, 0.8],
    ];
    const raw = Array.isArray(value) && value.length > 0 ? value : fallback;
    const matrix = Array.from({ length: dim }, (_, i) =>
        Array.from({ length: dim }, (_, j) => {
            const row = Array.isArray(raw[i]) ? (raw[i] as unknown[]) : [];
            const a = Number(row[j] ?? 0) || 0;
            const bRow = Array.isArray(raw[j]) ? (raw[j] as unknown[]) : [];
            const b = Number(bRow[i] ?? 0) || 0;
            return (a + b) / 2;
        }),
    );
    for (let i = 0; i < dim; i += 1) {
        matrix[i]![i] = Math.max(1e-3, matrix[i]?.[i] ?? 1);
    }
    return matrix;
}

function makeCells(wishart: Matrix, current: [number, number], done: boolean): VisualEntity[] {
    const dim = wishart.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < dim; row += 1) {
        for (let col = 0; col < dim; col += 1) {
            const computed = col <= row && (row < current[0] || (row === current[0] && col <= current[1]));
            let state: EntityState = "idle";
            if (done) state = "sorted";
            else if (row === current[0] && col === current[1]) state = "active";
            else if (computed) state = "visited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: (wishart[row]?.[col] ?? 0).toFixed(3),
                value: wishart[row]?.[col] ?? 0,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { df?: number; scale?: Matrix; seed?: number } | null) ?? {};
    const dim = Math.min(4, Math.max(1, Math.floor(Number(task.scale?.length ?? 3)) || 3));
    const df = Math.max(dim, Math.floor(Number(task.df ?? 7)) || 7);
    const scale = cleanScale(task.scale, dim);
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 12345)) || 12345);
    const state = { s: seed >>> 0 };
    const lower = cholesky(scale);
    const a: Matrix = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
    let wishart: Matrix = Array.from({ length: dim }, () => new Array<number>(dim).fill(0));
    let step = 0;

    const emit = (
        current: [number, number],
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | Matrix>,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(wishart, current, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: dim,
                cols: dim,
                df,
                scale: scale.map((row) => [...row]),
                cholesky: lower.map((row) => [...row]),
                a: a.map((row) => [...row]),
                b: [],
                wishart: wishart.map((row) => [...row]),
                current: [current[0], current[1]],
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit([-1, -1], 0, "init", `Cholesky factor of the ${dim} by ${dim} scale matrix for df ${df}.`, {});

    for (let i = 0; i < dim; i += 1) {
        a[i]![i] = Math.sqrt(chiSquare(state, df - i));
        yield emit([i, i], 1, "diagonal", `Diagonal entry A[${i}][${i}] is the square root of a chi-square with ${df - i} degree(s) of freedom.`, {});
    }
    for (let i = 1; i < dim; i += 1) {
        for (let j = 0; j < i; j += 1) {
            a[i]![j] = nextNormal(state);
            yield emit([i, j], 2, "off-diagonal", `Off-diagonal A[${i}][${j}] is a standard normal draw.`, {});
        }
    }

    yield emit([-1, -1], 3, "factor", `The lower-triangular Bartlett factor A is complete.`, {});
    const b = multiply(lower, a);
    yield emit([-1, -1], 4, "product", `Multiply B = L A, where L is the scale Cholesky factor.`, { b: b.map((row) => [...row]) });

    for (let i = 0; i < dim; i += 1) {
        for (let j = 0; j <= i; j += 1) {
            let total = 0;
            for (let k = 0; k < dim; k += 1) {
                total += (b[i]?.[k] ?? 0) * (b[j]?.[k] ?? 0);
            }
            wishart[i]![j] = total;
            wishart[j]![i] = total;
            yield emit([i, j], 5, "accumulate", `W[${i}][${j}] = W[${j}][${i}] = ${total.toFixed(4)} from the row products of B.`, { b: b.map((row) => [...row]) });
        }
    }

    yield emit([dim, dim], 6, "symmetry", `Every off-diagonal entry is mirrored, so W is exactly symmetric.`, { b: b.map((row) => [...row]) });
    yield emit([dim, dim], 7, "done", `Done: sampled a Wishart matrix with df ${df}.`, { b: b.map((row) => [...row]) }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A chi-square is the squared length of a normal vector. A Wishart is the matrix version: take several multivariate normal vectors and add their outer products. The Bartlett decomposition samples it by writing the matrix as L A A^T L^T, where L comes from the scale matrix and A is triangular with chi-square entries on the diagonal and normal entries below it.",
        invariants: [
            "The sampled matrix is symmetric by construction.",
            "The scale matrix must be positive definite for its Cholesky factor to exist.",
            "The degrees of freedom are at least the dimension, so every diagonal chi-square has a positive parameter.",
        ],
        correctness:
            "If z is a standard normal vector, then L A z has covariance L A A^T L^T. Each row of A has independent entries: a chi-square root on the diagonal and standard normals below it, which is exactly the distribution of a standard normal vector transformed by A. Summing df such outer products and multiplying by L on both sides yields a Wishart with scale L L^T and the requested degrees of freedom.",
        complexityRationale:
            "The Cholesky factor costs O(d^3) for dimension d. Drawing the entries is O(d^2) normals and chi-squares, forming B is O(d^3), and accumulating W is O(d^3). Space is O(d^2) for each stored matrix.",
        uses: [
            "Bayesian covariance estimation and inverse-Wishart priors",
            "Modeling sample covariance matrices in multivariate statistics",
            "Generating correlated multivariate normal data",
        ],
        references: [
            "Wishart, The Generalised Product Moment Distribution in Samples from a Normal Multivariate Population, 1928",
            "Bartlett, On the Theory of Statistical Regression, 1933",
        ],
        workedExample:
            "For dimension two with df three, A has a chi-square root with three degrees on the diagonal, a chi-square root with two degrees below it, and one standard normal. Then B = L A and W = B B^T is a symmetric two by two matrix.",
    },
    id: "wishart-distribution",
    name: "Wishart Distribution",
    category: "statistics-probability",
    complexity: { time: "O(d^3)", space: "O(d^2)" },
    defaultInput: {
        df: 7,
        scale: [[1, 0.3, 0.2], [0.3, 1, 0.1], [0.2, 0.1, 0.8]],
        seed: 12345,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "compute the Cholesky factor L of the scale matrix",
        "for each diagonal entry draw a chi-square with df minus i",
        "for each entry below the diagonal draw a standard normal",
        "assemble the lower-triangular factor A",
        "multiply B = L A",
        "for each row pair accumulate W[i][j] = sum over k of B[i][k] B[j][k]",
        "mirror the lower triangle into the upper triangle",
        "done: return the Wishart sample W",
    ],
};

export default module;
