/**
 * non-negative-matrix-factorization.ts - NMF by Multiplicative Updates
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Non-negative matrix factorization splits a non-negative data matrix V
 * (m by n) into two smaller non-negative factors W (m by r) and H (r by n)
 * whose product approximates V. The rank r is chosen much smaller than m or n,
 * so the factors act as a parts-based, additive code: every column of V is a
 * non-negative combination of the r columns of W.
 *
 * Lee and Seung's multiplicative rules update each factor in turn:
 *
 *   H <- H * (W^T V) / (W^T W H)
 *   W <- W * (V H^T) / (W H H^T)
 *
 * The elementwise ratio keeps every entry non-negative when the inputs are,
 * and each update never increases the Frobenius error ||V - W H||.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * m * n * r)
 *   Space: O(m * n + r * (m + n))
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The V block, the W block, and the H block are drawn as labeled cells.
 *   - The factor just updated is highlighted; the other stays settled.
 *   - Metadata carries the current error and the whole error history.
 *
 * References: Lee and Seung, "Learning the Parts of Objects by Non-negative
 * Matrix Factorization", Nature, 1999.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

interface NmfInput {
    matrix?: Matrix;
    rank?: number;
    iterations?: number;
    tolerance?: number;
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

function multiply(a: Matrix, b: Matrix): Matrix {
    const inner = b.length;
    const cols = b[0]?.length ?? 0;
    return a.map((row) =>
        Array.from({ length: cols }, (_unused, j) => {
            let sum = 0;
            for (let k = 0; k < inner; k += 1) sum += (row[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

function transpose(a: Matrix): Matrix {
    const rows = a.length;
    const cols = a[0]?.length ?? 0;
    return Array.from({ length: cols }, (_unused, j) =>
        Array.from({ length: rows }, (_unused2, i) => a[i]?.[j] ?? 0),
    );
}

/** Frobenius norm of V - W H. */
function reconstructionError(v: Matrix, w: Matrix, h: Matrix): number {
    const approx = multiply(w, h);
    let sum = 0;
    for (let i = 0; i < v.length; i += 1) {
        for (let j = 0; j < (v[i]?.length ?? 0); j += 1) {
            const diff = (v[i]?.[j] ?? 0) - (approx[i]?.[j] ?? 0);
            sum += diff * diff;
        }
    }
    return Math.sqrt(sum);
}

/** Elementwise multiplicative update of one factor. */
function multiplicativeUpdate(factor: Matrix, numerator: Matrix, denominator: Matrix): Matrix {
    return factor.map((row, i) =>
        row.map((value, j) => {
            const den = (denominator[i]?.[j] ?? 0) + 1e-9;
            return Math.max(0, value * ((numerator[i]?.[j] ?? 0) / den));
        }),
    );
}

/** Build the V, W and H cell blocks. */
function makeCells(v: Matrix, w: Matrix, h: Matrix, active: "none" | "W" | "H"): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const m = v.length;
    const n = v[0]?.length ?? 0;
    const r = w[0]?.length ?? 0;
    const size = 18;
    const gap = 20;
    const wOriginX = (n + 1) * gap;
    const hOriginY = (m + 1) * gap;

    const push = (id: string, value: number, state: EntityState, x: number, y: number, block: string, row: number, col: number) => {
        cells.push({
            id,
            type: "cell",
            label: value.toFixed(2),
            value,
            state,
            x,
            y,
            width: size,
            height: size,
            metadata: { block, row, col },
        });
    };

    for (let i = 0; i < m; i += 1) {
        for (let j = 0; j < n; j += 1) {
            push(`v-${i}-${j}`, v[i]?.[j] ?? 0, "sorted", j * gap, i * gap, "V", i, j);
        }
    }
    for (let i = 0; i < m; i += 1) {
        for (let k = 0; k < r; k += 1) {
            push(`w-${i}-${k}`, w[i]?.[k] ?? 0, active === "W" ? "active" : "idle", wOriginX + k * gap, i * gap, "W", i, k);
        }
    }
    for (let k = 0; k < r; k += 1) {
        for (let j = 0; j < n; j += 1) {
            push(`h-${k}-${j}`, h[k]?.[j] ?? 0, active === "H" ? "active" : "idle", j * gap, hOriginY + k * gap, "H", k, j);
        }
    }
    return cells;
}

/** The NMF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as NmfInput | null) ?? {};
    const v: Matrix = Array.isArray(task.matrix) && task.matrix.length > 0
        ? task.matrix.map((row) => (Array.isArray(row) ? row.map((value) => Math.max(0, Number(value))) : []))
        : [
              [5, 3, 0, 1],
              [4, 0, 0, 1],
              [1, 1, 0, 5],
              [1, 0, 0, 4],
              [0, 1, 5, 4],
          ];
    const m = v.length;
    const n = v[0]?.length ?? 0;
    const rank = Math.min(Math.max(1, Math.floor(Number(task.rank ?? 2)) || 2), Math.min(m, n));
    const iterations = Math.min(60, Math.max(1, Math.floor(Number(task.iterations ?? 12)) || 12));
    const tolerance = Math.max(1e-12, Number(task.tolerance ?? 1e-5) || 1e-5);
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const rng = makeRng(seed);

    let w: Matrix = Array.from({ length: m }, () => Array.from({ length: rank }, () => 0.1 + rng()));
    let h: Matrix = Array.from({ length: rank }, () => Array.from({ length: n }, () => 0.1 + rng()));

    let error = reconstructionError(v, w, h);
    const errors: number[] = [error];
    const base = { m, n, rank, iterations, tolerance, seed };

    yield {
        stepNumber: 0,
        entities: makeCells(v, w, h, "none"),
        edges: [],
        description: `Read a ${m} by ${n} non-negative matrix and target rank ${rank}.`,
        codeLineNumber: 0,
        layout: "matrix",
        meta: { ...base, iteration: 0, error, errors: errors.slice() },
    };

    yield {
        stepNumber: 1,
        entities: makeCells(v, w, h, "none"),
        edges: [],
        description: `Initialized W (${m} by ${rank}) and H (${rank} by ${n}) with positive values from seed ${seed}; error ${error.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "matrix",
        meta: { ...base, iteration: 0, error, errors: errors.slice() },
    };

    let step = 2;
    let converged = false;
    let iteration = 0;
    for (; iteration < iterations; iteration += 1) {
        const previous = error;

        const wt = transpose(w);
        h = multiplicativeUpdate(h, multiply(wt, v), multiply(multiply(wt, w), h));
        yield {
            stepNumber: step,
            entities: makeCells(v, w, h, "H"),
            edges: [],
            description: `Iteration ${iteration + 1}: updated H using H * (W^T V) / (W^T W H).`,
            codeLineNumber: 2,
            layout: "matrix",
            meta: { ...base, iteration, error: reconstructionError(v, w, h), errors: errors.slice() },
        };
        step += 1;

        w = multiplicativeUpdate(w, multiply(v, transpose(h)), multiply(w, multiply(h, transpose(h))));
        yield {
            stepNumber: step,
            entities: makeCells(v, w, h, "W"),
            edges: [],
            description: `Iteration ${iteration + 1}: updated W using W * (V H^T) / (W H H^T).`,
            codeLineNumber: 3,
            layout: "matrix",
            meta: { ...base, iteration, error: reconstructionError(v, w, h), errors: errors.slice() },
        };
        step += 1;

        error = reconstructionError(v, w, h);
        errors.push(error);
        yield {
            stepNumber: step,
            entities: makeCells(v, w, h, "none"),
            edges: [],
            description: `Iteration ${iteration + 1}: Frobenius error ||V - W H|| = ${error.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "matrix",
            meta: { ...base, iteration, error, errors: errors.slice() },
        };
        step += 1;

        const relative = Math.abs(previous - error) / (previous + 1e-12);
        converged = relative < tolerance;
        yield {
            stepNumber: step,
            entities: makeCells(v, w, h, "none"),
            edges: [],
            description: converged
                ? `Relative change ${relative.toExponential(2)} is below ${tolerance.toExponential(2)}; stopping.`
                : `Relative change ${relative.toExponential(2)} is still above the tolerance; continuing.`,
            codeLineNumber: 5,
            layout: "matrix",
            meta: { ...base, iteration, error, errors: errors.slice(), relativeChange: relative, converged },
        };
        step += 1;

        if (converged) {
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(v, w, h, "none"),
        edges: [],
        description: `Done after ${iteration + 1} iteration(s): final reconstruction error ${error.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "matrix",
        meta: {
            ...base,
            iteration: iteration + 1,
            error,
            errors: errors.slice(),
            converged,
            W: w.map((row) => row.slice()),
            H: h.map((row) => row.slice()),
            reconstruction: multiply(w, h),
        },
    };
}

/** The NMF module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine describing every column of a data table as a recipe: a little of part one, more of part two, none of part three. Non-negative matrix factorization discovers those parts and the recipe amounts at the same time. Because nothing may be negative, the parts add up rather than cancel, which is why the factors often look like meaningful pieces such as topics in a document or features in a face.",
        invariants: [
            "Every entry of W and H stays non-negative when V is non-negative, because each update multiplies by a non-negative ratio.",
            "The Frobenius error never increases across a multiplicative update of either factor.",
            "Each column of V is approximated by a non-negative combination of the columns of W.",
        ],
        correctness:
            "For fixed W the error as a function of H is convex, and the multiplicative rule is exactly the diagonal rescaling of a gradient step with a positive step size, so it decreases the objective unless H is already at a stationary point. Alternating between the two exact rules therefore produces a monotone sequence of errors bounded below by zero, which converges to a local minimum. The test checks monotonicity, non-negativity, and that the reported error matches an independent Frobenius computation.",
        complexityRationale:
            "Each update forms W^T V, W^T W H, V H^T and W H H^T, each of which costs O(m n r) or less, so one full iteration is O(m n r). With a fixed iteration count the total is O(iterations m n r). Storage is the data matrix plus the two factors.",
        uses: [
            "Topic modeling and document clustering",
            "Parts-based image and audio decomposition",
            "Recommender systems and latent factor analysis",
        ],
        references: [
            "Lee and Seung, Learning the Parts of Objects by Non-negative Matrix Factorization, Nature, 1999",
            "Berry, Browne, Langville, Pauca, and Plemmons, Algorithms and Applications for Approximate Nonnegative Matrix Factorization, 2007",
        ],
        workedExample:
            "A 5 by 4 matrix whose rows are mixtures of two hidden patterns is factored at rank two. After a dozen iterations the two columns of W recover the patterns up to scale and the rows of H hold the mixing amounts, while the reconstruction error falls steadily from its random initialization.",
    },
    id: "non-negative-matrix-factorization",
    name: "Non-negative Matrix Factorization",
    category: "ml-ai",
    complexity: { time: "O(iterations * m * n * r)", space: "O(m * n + r * (m + n))" },
    defaultInput: {
        matrix: [
            [5, 3, 0, 1],
            [4, 0, 0, 1],
            [1, 1, 0, 5],
            [1, 0, 0, 4],
            [0, 1, 5, 4],
        ],
        rank: 2,
        iterations: 12,
        tolerance: 1e-5,
        seed: 7,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "read V, the rank r, and the tolerance",
        "initialize W and H with positive values from the seed",
        "repeat: update H by H * (W^T V) / (W^T W H)",
        "update W by W * (V H^T) / (W H H^T)",
        "compute the Frobenius reconstruction error of V - W H",
        "until the relative error change is below the tolerance",
        "done: return the non-negative factors W and H",
    ],
};

export default module;
