/**
 * set-transformer.ts - Set Attention and Pooling
 *
 * A Set Transformer processes an unordered set: there are no positional
 * encodings, and the output must not depend on the order of the inputs. This
 * module runs one head of self-attention over the set and then mean-pools the
 * attended representations. The pooling block is what makes the summary
 * permutation-invariant, the property that distinguishes a set model from a
 * sequence model.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Numerically stable softmax over a vector. */
export function softmax(values: number[]): number[] {
    if (values.length === 0) {
        return [];
    }
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0) || 1;
    return exps.map((value) => value / total);
}

function dot(a: number[], b: number[]): number {
    return a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
}

function matVec(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) => dot(row, vector));
}

function project(tokens: number[][], weights: number[][]): number[][] {
    return tokens.map((row) => matVec(weights, row));
}

function makeCells(
    matrix: number[][],
    revealedRows: number,
    activeRow: number,
    z: number[][],
    pooled: number[],
    phase: "scores" | "weights" | "attended" | "pooled",
): VisualEntity[] {
    const n = matrix.length;
    const entities: VisualEntity[] = [];
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            const shown = r <= revealedRows;
            const value = matrix[r]?.[c] ?? 0;
            const state: EntityState = r === activeRow ? "comparing" : shown ? "sorted" : "idle";
            entities.push({
                id: `a-${r}-${c}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    for (let i = 0; i < n; i += 1) {
        const shown = phase === "attended" || phase === "pooled";
        const row = z[i] ?? [];
        entities.push({
            id: `z-${i}`,
            type: "cell",
            label: shown ? `z${i}=[${row.map((v) => v.toFixed(2)).join(",")}]` : "z?",
            value: shown ? Math.hypot(...row) : 0,
            state: shown ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col: i },
        });
    }
    for (let d = 0; d < pooled.length; d += 1) {
        const shown = phase === "pooled";
        entities.push({
            id: `p-${d}`,
            type: "cell",
            label: shown ? `pool${d}=${(pooled[d] ?? 0).toFixed(3)}` : "pool?",
            value: shown ? (pooled[d] ?? 0) : 0,
            state: shown ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n + 1, col: d },
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { tokens?: number[][]; wq?: number[][]; wk?: number[][]; wv?: number[][] } | null) ??
        {};
    const tokens =
        Array.isArray(task.tokens) && task.tokens.length > 0
            ? task.tokens
            : [
                  [1, 0, 0],
                  [0, 1, 0],
                  [1, 1, 0],
                  [0, 0, 1],
              ];
    const identity = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
    ];
    const wq = Array.isArray(task.wq) ? task.wq : identity;
    const wk = Array.isArray(task.wk) ? task.wk : [
        [0, 1, 0],
        [1, 0, 0],
        [0, 0, 1],
    ];
    const wv = Array.isArray(task.wv) ? task.wv : identity;
    const n = tokens.length;
    const d = tokens[0]?.length ?? 1;
    const scale = Math.sqrt(d);

    const queries = project(tokens, wq);
    const keys = project(tokens, wk);
    const values = project(tokens, wv);
    const scores = queries.map((q) => keys.map((k) => dot(q, k) / scale));
    const weights = scores.map((row) => softmax(row));
    const z = weights.map((row, i) =>
        values[0]?.map((_value, dim) => row.reduce((sum, a, j) => sum + a * (values[j]?.[dim] ?? 0), 0)) ?? [],
    );
    const pooled = Array.from({ length: d }, (_value, dim) =>
        z.reduce((sum, vector) => sum + (vector[dim] ?? 0), 0) / (n || 1),
    );
    const metaBase = { n, d, scale, tokens, pooled, z };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(scores, -1, -1, z, pooled, "scores"),
        edges: [],
        description: `Project ${n} set elements to queries, keys, and values of width ${d}; no positional encoding is used.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase },
    };
    step += 1;

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(scores, i, i, z, pooled, "scores"),
            edges: [],
            description: `Score row ${i}: s_${i}j = q${i} . k_j / sqrt(${d}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...metaBase, row: i },
        };
        step += 1;
    }

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(weights, i, i, z, pooled, "weights"),
            edges: [],
            description: `Softmax row ${i}: weights ${weights[i]?.map((v) => v.toFixed(3)).join(", ")} sum to one.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...metaBase, row: i, weights: weights[i] },
        };
        step += 1;
    }

    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(weights, n - 1, -1, z, pooled, "attended"),
            edges: [],
            description: `Attend for element ${i}: z${i} = sum_j a_${i}j v_j = ${(z[i] ?? []).map((v) => v.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...metaBase, attended: i, z },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(weights, n - 1, -1, z, pooled, "pooled"),
        edges: [],
        description: `Mean-pool the attended set: pooled = ${pooled.map((v) => v.toFixed(3)).join(", ")}, independent of input order.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...metaBase, pooled },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(weights, n - 1, -1, z, pooled, "pooled"),
        edges: [],
        description: "Done: the attention weights and the permutation-invariant set summary are ready.",
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...metaBase, pooled, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A set has no order, so a model for sets must treat every element the same way and produce a summary that does not change when the elements are shuffled. Set attention lets each element look at every other element, and symmetric pooling then collapses the attended elements into one vector. Because both steps are equivariant and symmetric respectively, the final summary is permutation-invariant.",
        invariants: [
            "Every row of the attention weight matrix sums to one.",
            "The pooled output is unchanged by any permutation of the input set.",
            "No positional information enters the computation.",
        ],
        correctness:
            "Self-attention computes a weighted average of value vectors with weights from a row-wise softmax, so each row is a convex combination. Mean pooling averages the attended vectors across elements. Permuting the input permutes the rows and the corresponding columns of the score matrix identically, the softmax rows are permuted with them, and the average over all rows is unchanged, which proves invariance.",
        complexityRationale:
            "Scoring every pair of n elements of width d costs O(n^2 d), the softmax is O(n^2), and attention plus pooling is O(n^2 d). Space is O(n^2 + n d) for the weight matrix and the representations.",
        uses: [
            "Learning on point clouds and unordered collections",
            "Multiple-instance learning over bags of features",
            "Permutation-invariant aggregation in relational and graph models",
        ],
        references: [
            "Lee et al., Set Transformer: A Framework for Attention-based Permutation-Invariant Neural Networks, ICML 2019",
            "Vaswani et al., Attention Is All You Need, NeurIPS 2017",
        ],
        workedExample:
            "For two tokens x0 = (1, 0) and x1 = (0, 1) with identity projections, the scores are 1, 0, 0, 1 scaled by sqrt(2). Each softmax row is about (0.67, 0.33), and the mean of the attended vectors equals the mean of the values because the weight rows average to a constant row.",
    },
    id: "set-transformer",
    name: "Set Transformer Attention",
    category: "ml-ai",
    complexity: { time: "O(n^2 d)", space: "O(n^2 + n d)" },
    defaultInput: {
        tokens: [
            [1, 0, 0],
            [0, 1, 0],
            [1, 1, 0],
            [0, 0, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given a set of n vectors, project each to queries, keys, and values",
        "for each pair (i, j), compute the score s_ij = q_i . k_j / sqrt(d)",
        "softmax each row of scores to get attention weights a_ij",
        "form the attended representation z_i = sum_j a_ij v_j",
        "mean-pool the attended set to get a permutation-invariant summary",
        "done: report the attention weights and the pooled summary",
    ],
};

export default module;
