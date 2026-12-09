/**
 * perceiver.ts - Perceiver Latent Bottleneck
 *
 * A Perceiver keeps a small latent array and repeatedly pulls information from
 * a much larger input array by cross-attention, then lets the latents exchange
 * information by self-attention. Because attention always happens against the
 * fixed-size latent array, the cost does not grow with the input length.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

const WQ: Matrix = [
    [0.8, 0.1],
    [-0.2, 0.7],
];
const WK: Matrix = [
    [0.6, -0.3],
    [0.4, 0.9],
];
const WV: Matrix = [
    [0.5, 0.2],
    [-0.1, 0.8],
];

function dot(a: number[], b: number[]): number {
    let total = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
        total += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return total;
}

function matVec(weights: Matrix, vector: number[]): number[] {
    return weights.map((row) => dot(row, vector));
}

function softmax(scores: number[]): number[] {
    const max = Math.max(...scores, 0);
    const exps = scores.map((s) => Math.exp(s - max));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((e) => e / Math.max(1e-12, total));
}

function layerNorm(vector: number[]): number[] {
    const mean = vector.reduce((a, b) => a + b, 0) / Math.max(1, vector.length);
    const variance = vector.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, vector.length);
    const scale = 1 / Math.sqrt(variance + 1e-6);
    return vector.map((v) => (v - mean) * scale);
}

function attention(queries: Matrix, keys: Matrix, values: Matrix): { out: Matrix; weights: Matrix } {
    const scale = 1 / Math.sqrt(Math.max(1, queries[0]?.length ?? 1));
    const weights = queries.map((query) => softmax(keys.map((key) => dot(query, key) * scale)));
    const out = weights.map((row) => {
        const result = new Array<number>(values[0]?.length ?? 0).fill(0);
        row.forEach((weight, k) => {
            const value = values[k] ?? [];
            for (let d = 0; d < result.length; d += 1) {
                result[d] = (result[d] ?? 0) + weight * (value[d] ?? 0);
            }
        });
        return result;
    });
    return { out, weights };
}

function cleanMatrix(value: unknown, fallback: Matrix, width: number): Matrix {
    if (!Array.isArray(value) || value.length === 0) {
        return fallback.map((row) => row.slice(0, width));
    }
    return value.map((row) => {
        const source = Array.isArray(row) ? row : [];
        const cleaned = Array.from({ length: width }, (_, i) => Number(source[i] ?? 0) || 0);
        return cleaned;
    });
}

function makeCells(latents: Matrix, tokens: Matrix, activeRow: number, phase: string): VisualEntity[] {
    const rows = latents.length + tokens.length;
    const cols = Math.max(...latents.map((r) => r.length), ...tokens.map((r) => r.length), 1);
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows; row += 1) {
        const region = row < latents.length ? "latent" : "input";
        const values = region === "latent" ? latents[row] ?? [] : tokens[row - latents.length] ?? [];
        for (let col = 0; col < cols; col += 1) {
            let state: EntityState = "idle";
            if (phase === "done") state = "sorted";
            else if (region === "latent" && row === activeRow) state = "highlight";
            else if (region === "input") state = "comparing";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: (values[col] ?? 0).toFixed(2),
                value: values[col] ?? 0,
                state,
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, region },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tokens?: Matrix; latents?: Matrix; blocks?: number } | null) ?? {};
    const tokens = cleanMatrix(task.tokens, [[1, 0], [0, 1], [1, 1], [-1, 0.5]], 2);
    let latents = cleanMatrix(task.latents, [[0.2, -0.1], [-0.3, 0.4], [0.1, 0.2]], 2);
    const blocks = Math.min(4, Math.max(1, Math.floor(Number(task.blocks ?? 2)) || 2));
    let step = 0;

    const emit = (
        activeRow: number,
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | Matrix>,
    ): VisualFrame => {
        const uniform = latents.map(() => tokens.map(() => 1 / Math.max(1, tokens.length)));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(latents, tokens, activeRow, phase),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: latents.length + tokens.length,
                cols: Math.max(...latents.map((r) => r.length), ...tokens.map((r) => r.length), 1),
                latents: latents.map((row) => [...row]),
                tokens: tokens.map((row) => [...row]),
                attention: uniform,
                selfAttention: latents.map((_, i) => latents.map((__, j) => (i === j ? 1 : 0))),
                blocks,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(-1, 0, "init", `Start with ${tokens.length} input elements and ${latents.length} latents of width ${latents[0]?.length ?? 0}.`, {});

    for (let block = 0; block < blocks; block += 1) {
        yield emit(-1, 1, "block-start", `Block ${block + 1} of ${blocks}: refresh the latents from the input array.`, { block: block + 1 });
        const queries = latents.map((row) => matVec(WQ, row));
        const keys = tokens.map((row) => matVec(WK, row));
        const values = tokens.map((row) => matVec(WV, row));
        yield emit(-1, 2, "cross-project", `Block ${block + 1}: project latents to queries and inputs to keys and values.`, { block: block + 1, queries: queries.map((r) => [...r]), keys: keys.map((r) => [...r]), values: values.map((r) => [...r]) });

        const cross = attention(queries, keys, values);
        yield emit(-1, 3, "cross-softmax", `Cross-attention weights: each of ${latents.length} latents distributes mass over ${tokens.length} inputs.`, { block: block + 1, attention: cross.weights.map((r) => [...r]) });

        latents = latents.map((row, i) => row.map((v, d) => v + (cross.out[i]?.[d] ?? 0)));
        yield emit(-1, 4, "cross-update", `Add the cross-attention result to the latents with a residual connection.`, { block: block + 1, attention: cross.weights.map((r) => [...r]) });

        const selfQueries = latents.map((row) => matVec(WQ, row));
        const selfKeys = latents.map((row) => matVec(WK, row));
        const selfValues = latents.map((row) => matVec(WV, row));
        const self = attention(selfQueries, selfKeys, selfValues);
        latents = latents.map((row, i) => row.map((v, d) => v + (self.out[i]?.[d] ?? 0)));
        yield emit(-1, 5, "self-attention", `Block ${block + 1}: latents exchange information through self-attention.`, { block: block + 1, selfAttention: self.weights.map((r) => [...r]) });

        latents = latents.map(layerNorm);
        yield emit(-1, 6, "normalize", `Normalize each latent to zero mean and unit variance.`, { block: block + 1 });
    }

    yield emit(-1, 7, "done", `Done: ${blocks} block(s) produced ${latents.length} refined latents independent of the input length.`, {});
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of letting every input element attend to every other one, a Perceiver first compresses the input into a small set of latents with cross-attention. The latents then talk to each other with ordinary self-attention. Repeating that pair lets a fixed-size latent state summarize an arbitrarily long input.",
        invariants: [
            "The latent array keeps a fixed size regardless of the input length.",
            "Every attention row is a probability distribution that sums to one.",
            "Residual connections preserve the previous latent values before normalization.",
        ],
        correctness:
            "Cross-attention computes a softmax-weighted average of projected input values, so each latent is a convex combination of the inputs. Self-attention then mixes those summaries. Because the weighted averages are bounded by their inputs, the latent state cannot blow up, and layer normalization keeps the scale stable across blocks.",
        complexityRationale:
            "Each cross-attention layer costs O(m * n * d) for m latents, n inputs, and width d, while self-attention costs O(m^2 * d). With a fixed number of blocks the total is linear in the input length n, and the stored state is O(m * d + n * d).",
        uses: [
            "Multimodal models that consume images, audio, and point clouds with one architecture",
            "Long-context encoders where quadratic input attention is too expensive",
            "Learning compact latent summaries for downstream prediction",
        ],
        references: [
            "Jaegle et al., Perceiver: General Perception with Iterative Attention, 2021",
            "Jaegle et al., Perceiver IO: A General Architecture for Structured Inputs and Outputs, 2022",
        ],
        workedExample:
            "With three latents and four inputs of width two, the first cross-attention step gives every latent a weighted average of the four projected inputs. Self-attention then blends those three summaries, and the second block repeats the process on the refined latents.",
    },
    id: "perceiver",
    name: "Perceiver",
    category: "ml-ai",
    complexity: { time: "O(blocks * (m * n * d + m^2 * d))", space: "O(m * d + n * d)" },
    defaultInput: {
        tokens: [[1, 0], [0, 1], [1, 1], [-1, 0.5]],
        latents: [[0.2, -0.1], [-0.3, 0.4], [0.1, 0.2]],
        blocks: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the input array and the small latent array",
        "for each Perceiver block",
        "project latents to queries and inputs to keys and values",
        "score every latent against every input and apply softmax",
        "update the latents by cross-attention with a residual",
        "let the latents exchange information by self-attention",
        "normalize each latent and keep the residual scale stable",
        "done: return the refined latent array",
    ],
};

export default module;
