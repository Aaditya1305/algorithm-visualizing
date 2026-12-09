/**
 * barlow-twins.ts - Barlow Twins Self-Supervised Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Barlow Twins embeds two augmented views of the same batch, standardizes each
 * feature across the batch, and computes the cross-correlation matrix between
 * the two embeddings. The loss pushes that matrix toward the identity: the
 * diagonal term rewards matching representation of the two views (invariance),
 * while the off-diagonal term penalizes redundant, correlated features
 * (redundancy reduction). No negatives, momentum encoder, or predictor are
 * needed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N * P * Q) for N samples and P, Q embedding dimensions
 *   Space: O(P * Q) for the cross-correlation matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each cell is one entry of the cross-correlation matrix.
 *   - The diagonal is highlighted for the invariance term.
 *   - Off-diagonal cells are highlighted for the redundancy term.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const EPS = 1e-8;

interface BarlowInput {
    viewA?: number[][];
    viewB?: number[][];
    lambda?: number;
}

/** Standardize every feature (column) across the batch to zero mean, unit variance. */
function standardize(view: number[][]): number[][] {
    const rows = view.length;
    const cols = view[0]?.length ?? 0;
    const out: number[][] = view.map((row) => row.slice());
    for (let j = 0; j < cols; j += 1) {
        let mean = 0;
        for (let i = 0; i < rows; i += 1) mean += out[i]?.[j] ?? 0;
        mean /= rows || 1;
        let variance = 0;
        for (let i = 0; i < rows; i += 1) {
            const d = (out[i]?.[j] ?? 0) - mean;
            variance += d * d;
        }
        const std = Math.sqrt(variance / (rows || 1)) + EPS;
        for (let i = 0; i < rows; i += 1) {
            out[i]![j] = ((out[i]?.[j] ?? 0) - mean) / std;
        }
    }
    return out;
}

/** Raw (undivided) cross-correlation sums between two views. */
function rawCross(a: number[][], b: number[][]): number[][] {
    const n = Math.min(a.length, b.length);
    const p = a[0]?.length ?? 0;
    const q = b[0]?.length ?? 0;
    const sums: number[][] = Array.from({ length: p }, () => new Array<number>(q).fill(0));
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < p; j += 1) {
            for (let k = 0; k < q; k += 1) {
                sums[j]![k] = (sums[j]?.[k] ?? 0) + (a[i]?.[j] ?? 0) * (b[i]?.[k] ?? 0);
            }
        }
    }
    return sums;
}

function scale(matrix: number[][], factor: number): number[][] {
    return matrix.map((row) => row.map((value) => value * factor));
}

function zeroMatrix(rows: number, cols: number): number[][] {
    return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

/** Invariance term: sum over the diagonal of (1 - C_jj)^2. */
function invarianceTerm(c: number[][]): number {
    let total = 0;
    for (let j = 0; j < c.length; j += 1) {
        const gap = 1 - (c[j]?.[j] ?? 0);
        total += gap * gap;
    }
    return total;
}

/** Redundancy term: lambda times the squared off-diagonal entries. */
function redundancyTerm(c: number[][], lambda: number): number {
    let total = 0;
    for (let j = 0; j < c.length; j += 1) {
        const row = c[j] ?? [];
        for (let k = 0; k < row.length; k += 1) {
            if (j !== k) total += lambda * (row[k] ?? 0) ** 2;
        }
    }
    return total;
}

function makeCells(
    matrix: number[][],
    highlight: "none" | "diagonal" | "off" | "all",
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, r) => {
        row.forEach((value, c) => {
            const onDiagonal = r === c;
            let state: EntityState = "idle";
            if (highlight === "all") state = "sorted";
            else if (highlight === "diagonal") state = onDiagonal ? "comparing" : "idle";
            else if (highlight === "off") state = onDiagonal ? "idle" : "comparing";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, diagonal: onDiagonal },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BarlowInput | null) ?? {};
    const viewA: number[][] = Array.isArray(task.viewA)
        ? task.viewA
        : [
              [1.0, 0.2, -0.4],
              [0.8, -0.3, 0.1],
              [0.2, 0.7, 0.5],
              [-0.5, 0.4, 0.9],
          ];
    const viewB: number[][] = Array.isArray(task.viewB)
        ? task.viewB
        : [
              [0.9, 0.1, -0.5],
              [0.7, -0.2, 0.2],
              [0.3, 0.6, 0.4],
              [-0.4, 0.5, 0.8],
          ];
    const lambda = typeof task.lambda === "number" ? Math.max(0, task.lambda) : 0.005;
    const dimA = viewA[0]?.length ?? 0;
    const dimB = viewB[0]?.length ?? 0;
    const base = { rows: dimA, cols: dimB, lambda, batch: Math.min(viewA.length, viewB.length) };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(zeroMatrix(dimA, dimB), "none"),
        edges: [],
        description: `Barlow Twins on ${base.batch} samples with embedding sizes ${dimA} and ${dimB}, redundancy weight ${lambda}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };
    step += 1;

    const a = standardize(viewA);
    const b = standardize(viewB);
    yield {
        stepNumber: step,
        entities: makeCells(zeroMatrix(dimA, dimB), "none"),
        edges: [],
        description: "Standardized each feature across the batch to zero mean and unit variance.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, viewA: a, viewB: b },
    };
    step += 1;

    const sums = rawCross(a, b);
    yield {
        stepNumber: step,
        entities: makeCells(sums, "all"),
        edges: [],
        description: "Accumulated the per-sample outer products into raw cross-correlation sums.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, raw: sums },
    };
    step += 1;

    const c = scale(sums, 1 / (base.batch || 1));
    yield {
        stepNumber: step,
        entities: makeCells(c, "all"),
        edges: [],
        description: "Divided by the batch size to obtain the cross-correlation matrix C.",
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, cMatrix: c },
    };
    step += 1;

    const invariance = invarianceTerm(c);
    yield {
        stepNumber: step,
        entities: makeCells(c, "diagonal"),
        edges: [],
        description: `Invariance term: the diagonal should equal one, contributing ${invariance.toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, cMatrix: c, invariance },
    };
    step += 1;

    const redundancy = redundancyTerm(c, lambda);
    yield {
        stepNumber: step,
        entities: makeCells(c, "off"),
        edges: [],
        description: `Redundancy term: off-diagonal correlations are penalized, contributing ${redundancy.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, cMatrix: c, invariance, redundancy },
    };
    step += 1;

    const loss = invariance + redundancy;
    yield {
        stepNumber: step,
        entities: makeCells(c, "all"),
        edges: [],
        description: `Total Barlow Twins loss is ${loss.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, cMatrix: c, invariance, redundancy, loss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(c, "all"),
        edges: [],
        description: `Done: loss ${loss.toFixed(5)} with off-diagonal energy ${redundancy.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, cMatrix: c, invariance, redundancy, loss, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of comparing embeddings of different images and pushing negatives apart, Barlow Twins compares the two views feature by feature. If feature j means the same thing in both views, their correlation is one; if two different features carry the same information, their cross-correlation is large and gets penalized. The result is a representation whose dimensions are individually stable across augmentations and mutually non-redundant.",
        invariants: [
            "After standardization every feature across the batch has zero mean and unit variance.",
            "The cross-correlation matrix has entries in [-1, 1] because each is a correlation of standardized variables.",
            "The loss is a sum of squares, so it is never negative.",
        ],
        correctness:
            "The invariance term is minimized exactly when the diagonal is one, meaning each feature is perfectly predictable from the same feature in the other view. The redundancy term is minimized when distinct features are uncorrelated. Together the two terms drive the cross-correlation matrix toward the identity, whose rank equals the embedding dimension, so the representation keeps as many independent directions as it has units. Each frame evaluates the definition directly.",
        complexityRationale:
            "Accumulating the matrix costs one product per sample and pair of embedding coordinates, O(N P Q). Standardization is linear in the data. Only the P by Q matrix and the two embeddings are stored.",
        uses: [
            "Self-supervised pretraining of image backbones without negatives",
            "Representation learning for downstream classification and detection",
            "Any multimodal setting where paired views share content",
        ],
        references: [
            "Zbontar et al., Barlow Twins: Self-Supervised Learning via Redundancy Reduction, ICML 2021",
            "Loo, On the diagonalization of sample covariance matrices, 2008 (spectral background)",
        ],
        workedExample:
            "For a batch of four samples and two embedding dimensions, suppose the standardized views give C = [[1, 0.2], [0.2, 1]]. The invariance term is 0 + 0 = 0, and with lambda = 0.005 the redundancy term is 0.005 * (0.04 + 0.04) = 0.0004, so the total loss is 0.0004.",
    },
    id: "barlow-twins",
    name: "Barlow Twins",
    category: "ml-ai",
    complexity: { time: "O(N P Q)", space: "O(P Q)" },
    defaultInput: {
        viewA: [
            [1.0, 0.2, -0.4],
            [0.8, -0.3, 0.1],
            [0.2, 0.7, 0.5],
            [-0.5, 0.4, 0.9],
        ],
        viewB: [
            [0.9, 0.1, -0.5],
            [0.7, -0.2, 0.2],
            [0.3, 0.6, 0.4],
            [-0.4, 0.5, 0.8],
        ],
        lambda: 0.005,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize two view embedding matrices and the redundancy weight",
        "standardize each feature across the batch in both views",
        "accumulate the cross-correlation matrix C from outer products",
        "divide by the batch size to finish C",
        "add the invariance term (1 - C_jj)^2 on the diagonal",
        "add the redundancy term lambda * C_jk^2 off the diagonal",
        "sum both terms into the total loss",
        "done: report the loss and the off-diagonal energy",
    ],
};

export default module;
