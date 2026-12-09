/**
 * faddeev-leverrier.ts - Faddeev-LeVerrier Characteristic Polynomial.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Computes the characteristic polynomial of an n by n matrix A:
 *
 *     p(lambda) = det(lambda I - A) = lambda^n + c1 lambda^(n-1) + ... + cn
 *
 * The algorithm builds a sequence of matrices M(k) = A M(k-1) + c(k-1) I and
 * reads each coefficient from a trace: c(k) = -trace(A M(k)) / k. It avoids
 * symbolic determinants entirely, using only matrix products and traces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) with naive matrix multiplication, O(n) iterations of O(n^3)
 *   Space: O(n^2) for the running matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix entries of M(k) are shown as a grid of cells.
 *   - The coefficient being computed is YELLOW (comparing).
 *   - Coefficients already known are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function zeros(n: number): Matrix {
    return Array.from({ length: n }, () => new Array<number>(n).fill(0));
}

function identity(n: number): Matrix {
    const out = zeros(n);
    for (let i = 0; i < n; i += 1) {
        const row = out[i];
        if (row) row[i] = 1;
    }
    return out;
}

function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    const out = zeros(n);
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            let sum = 0;
            for (let k = 0; k < n; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            const row = out[i];
            if (row) row[j] = sum;
        }
    }
    return out;
}

function add(a: Matrix, b: Matrix): Matrix {
    return a.map((row, i) => row.map((value, j) => value + (b[i]?.[j] ?? 0)));
}

function scale(a: Matrix, factor: number): Matrix {
    return a.map((row) => row.map((value) => value * factor));
}

function trace(a: Matrix): number {
    let sum = 0;
    for (let i = 0; i < a.length; i += 1) sum += a[i]?.[i] ?? 0;
    return sum;
}

/** Format a number compactly, hiding floating-point dust. */
function fmt(value: number): string {
    const rounded = Math.round(value);
    if (Math.abs(value - rounded) < 1e-9) return `${rounded}`;
    return value.toFixed(4);
}

/**
 * Render the running matrix plus the coefficient row as grid cells.
 *
 * @param matrix The M(k) matrix.
 * @param coefficients Known coefficients, c0 first.
 * @param activeCoefficient Index of the coefficient just computed.
 * @returns Cell entities.
 */
function display(matrix: Matrix, coefficients: number[], activeCoefficient = -1): VisualEntity[] {
    const n = matrix.length;
    const entities: VisualEntity[] = [];
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: fmt(value),
                value,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind: "matrix" },
            });
        }
    }
    coefficients.forEach((value, k) => {
        const state: EntityState = k === activeCoefficient ? "comparing" : "sorted";
        entities.push({
            id: `coef-${k}`,
            type: "cell",
            label: `c${k}=${fmt(value)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col: k, kind: "coefficient" },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][] } | null) ?? {};
    const supplied = task.matrix;
    const valid =
        Array.isArray(supplied) &&
        supplied.length >= 1 &&
        supplied.length <= 4 &&
        supplied.every(
            (row) =>
                Array.isArray(row) &&
                row.length === supplied.length &&
                row.every((value) => typeof value === "number" && Number.isFinite(value)),
        );
    const A: Matrix = valid
        ? supplied.map((row) => row.slice())
        : [
              [2, 1, 0],
              [0, 2, 1],
              [0, 0, 3],
          ];
    const n = A.length;

    let step = 0;
    let M = zeros(n);
    const coefficients: number[] = [1];

    yield {
        stepNumber: step,
        entities: display(M, coefficients, 0),
        edges: [],
        description: `Characteristic polynomial of a ${n} by ${n} matrix: start with M = 0 and c0 = 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: n + 1, cols: Math.max(n, n + 1), n, coefficients: [...coefficients] },
    };
    step += 1;

    for (let k = 1; k <= n; k += 1) {
        // M = A M + c(k-1) I
        M = add(multiply(A, M), scale(identity(n), coefficients[k - 1] ?? 0));

        yield {
            stepNumber: step,
            entities: display(M, coefficients, k - 1),
            edges: [],
            description: `k = ${k}: M = A M + c${k - 1} I.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: n + 1, cols: Math.max(n, n + 1), k, coefficients: [...coefficients] },
        };
        step += 1;

        const t = trace(multiply(A, M));

        yield {
            stepNumber: step,
            entities: display(M, coefficients, k - 1),
            edges: [],
            description: `trace(A M) = ${fmt(t)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: n + 1, cols: Math.max(n, n + 1), k, trace: t },
        };
        step += 1;

        const ck = -t / k;
        coefficients.push(ck);

        yield {
            stepNumber: step,
            entities: display(M, coefficients, k),
            edges: [],
            description: `c${k} = -trace(A M) / ${k} = ${fmt(ck)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: n + 1, cols: Math.max(n, n + 1), k, coefficient: ck },
        };
        step += 1;
    }

    const polynomial = ["lambda^" + n]
        .concat(
            coefficients.slice(1).map((value, index) => {
                const power = n - index - 1;
                const term = power === 0 ? "" : power === 1 ? " lambda" : ` lambda^${power}`;
                return `${value < 0 ? "-" : "+"} ${fmt(Math.abs(value))}${term}`;
            }),
        )
        .join(" ");

    yield {
        stepNumber: step,
        entities: display(M, coefficients, -1),
        edges: [],
        description: `p(lambda) = ${polynomial}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: n + 1,
            cols: Math.max(n, n + 1),
            n,
            coefficients: [...coefficients],
            polynomial,
        },
    };
}

const module: AlgorithmModule = {
    id: "faddeev-leverrier",
    name: "Faddeev-LeVerrier Algorithm",
    category: "math",
    complexity: { time: "O(n^4)", space: "O(n^2)" },
    defaultInput: {
        matrix: [
            [2, 1, 0],
            [0, 2, 1],
            [0, 0, 3],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the n by n matrix A; set M = 0 and c0 = 1",
        "for k = 1 to n set M = A M + c(k-1) I",
        "compute the trace of A M",
        "set c(k) = -trace(A M) / k",
        "return lambda^n + c1 lambda^(n-1) + ... + cn",
    ],
    education: {
        intuition:
            "The characteristic polynomial hides in the traces of powers of A. Faddeev and LeVerrier found a way to peel off one coefficient at a time by maintaining a single matrix M that already contains the previous coefficients, so each round needs only one matrix product and one trace.",
        invariants: [
            "After round k, the coefficients c1 through ck are correct for A.",
            "The matrix M after round k equals A^(k) + c1 A^(k-1) + ... + c(k-1) A.",
            "Newton's identity k c(k) = -sum over j of c(k-j) trace(A^j) is satisfied at every round.",
        ],
        correctness:
            "The recurrence is exactly Newton's identities for the elementary symmetric functions of the eigenvalues, with trace(A^j) playing the role of the power sums. Since the eigenvalues are the roots of the characteristic polynomial, reconstructing the polynomial from its power sums is exact over the reals.",
        complexityRationale:
            "There are n rounds, and each round performs one matrix product A M plus another A M for the trace, both O(n^3) with the naive method, so the total is O(n^4). Storing M and the temporary products takes O(n^2) space.",
        uses: [
            "Finding eigenvalues as roots of the characteristic polynomial",
            "Control theory, where the characteristic polynomial gives poles",
            "Cayley-Hamilton based matrix computations",
        ],
        references: [
            "Faddeev and Faddeeva, Computational Methods of Linear Algebra, 1963",
            "LeVerrier, Sur les variations séculaires des éléments des orbites, 1840",
        ],
        workedExample:
            "For the diagonal matrix with entries 2, 2, 3 the polynomial is (lambda - 2)^2 (lambda - 3) = lambda^3 - 7 lambda^2 + 16 lambda - 12, so the coefficients are -7, 16, -12.",
    },
};

export default module;
