/**
 * tucker-decomposition.ts - Tucker Tensor Representation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Tucker decomposition writes a tensor as a small core tensor multiplied by
 * one factor matrix per mode. For a third-order tensor T,
 *
 *     T[i][j][k] = sum over a, b, c of G[a][b][c] * A[i][a] * B[j][b] * C[k][c].
 *
 * The core holds the multilinear interactions and each factor maps that mode's
 * rank coordinates to the actual index set. The storage is the core plus the
 * three factors, which can be far smaller than the dense tensor.
 *
 * The visualization performs the three mode products one at a time, shrinking
 * the working tensor from (r1, r2, r3) to (I1, I2, I3), then reports the
 * reconstruction error against an optional original tensor.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Reconstruct:  O(I1·I2·I3·r1·r2·r3) here; O(I1·I2·I3·(r1+r2+r3)) with
 *                 per-mode products
 *   Space:        O(r1·r2·r3 + I1·r1 + I2·r2 + I3·r3)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each frame shows the current working tensor as a grid of cells,
 *     rows flattened over the first two modes and columns over the third.
 *   - The slice being contracted is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The core is dense but small; the factors are tall and thin.
 *   - Setting all ranks equal to the dimensions recovers the dense tensor.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_CORE: number[][][] = [
    [[1, 0], [0, 2]],
    [[0, 1], [1, 0]],
];
const DEFAULT_FACTORS: number[][][] = [
    [[1, 0], [0, 1], [1, 1]],
    [[1, 0, 1], [0, 1, 1]],
    [[1, 1], [1, -1]],
];

function fitMatrix(raw: unknown, rows: number, cols: number): number[][] {
    const source = Array.isArray(raw) ? raw : [];
    return Array.from({ length: rows }, (_, i) => {
        const line = Array.isArray(source[i]) ? (source[i] as unknown[]) : [];
        return Array.from({ length: cols }, (_, j) => {
            const value = line[j];
            return typeof value === "number" ? value : 0;
        });
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { core?: number[][][]; factors?: number[][][]; original?: number[][][] } | null) ??
        {};

    const rawCore = Array.isArray(task.core) ? task.core.slice(0, 3) : DEFAULT_CORE;
    const core: number[][][] = rawCore.map((plane) =>
        (Array.isArray(plane) ? plane.slice(0, 3) : []).map((row) =>
            (Array.isArray(row) ? row.slice(0, 3) : []).map((value) =>
                typeof value === "number" ? value : 0,
            ),
        ),
    );
    const coreValid =
        core.length > 0 && (core[0]?.length ?? 0) > 0 && (core[0]?.[0]?.length ?? 0) > 0;
    const G = coreValid ? core : DEFAULT_CORE;
    const r1 = G.length;
    const r2 = G[0]?.length ?? 1;
    const r3 = G[0]?.[0]?.length ?? 1;

    const rawFactors = Array.isArray(task.factors) ? task.factors : DEFAULT_FACTORS;
    const factorSource = (index: number): number[][] => {
        const raw = rawFactors[index];
        if (Array.isArray(raw) && raw.length > 0) return raw.slice(0, 4) as number[][];
        return (DEFAULT_FACTORS[index] ?? [[1]]) as number[][];
    };
    const sourceA = factorSource(0);
    const sourceB = factorSource(1);
    const sourceC = factorSource(2);
    const I1 = sourceA.length;
    const I2 = sourceB.length;
    const I3 = sourceC.length;
    const A = fitMatrix(sourceA, I1, r1);
    const B = fitMatrix(sourceB, I2, r2);
    const C = fitMatrix(sourceC, I3, r3);

    let step = 0;

    const cells = (tensor: number[][][], active: number, stage: string): VisualEntity[] => {
        const out: VisualEntity[] = [];
        const d2 = tensor[0]?.length ?? 0;
        const d3 = tensor[0]?.[0]?.length ?? 0;
        for (let i = 0; i < tensor.length; i += 1) {
            for (let j = 0; j < d2; j += 1) {
                for (let k = 0; k < d3; k += 1) {
                    const value = tensor[i]?.[j]?.[k] ?? 0;
                    out.push({
                        id: `${stage}-${i}-${j}-${k}`,
                        type: "cell",
                        label: String(value),
                        value,
                        state: active >= 0 && i === active ? "comparing" : "unvisited",
                        x: 0,
                        y: 0,
                        width: 0,
                        height: 0,
                        metadata: { row: i * d2 + j, col: k, mode1: i, mode2: j, mode3: k },
                    });
                }
            }
        }
        return out;
    };

    const frame = (
        description: string,
        line: number,
        stage: string,
        tensor: number[][][],
        active: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(tensor, active, stage),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            stage,
            shape: [tensor.length, tensor[0]?.length ?? 0, tensor[0]?.[0]?.length ?? 0],
            ...extra,
        },
    });

    yield frame(
        `Read core ${r1}×${r2}×${r3} and factors A ${I1}×${r1}, B ${I2}×${r2}, C ${I3}×${r3}.`,
        0,
        "core",
        G,
        -1,
    );
    step += 1;

    const mode1: number[][][] = [];
    for (let i = 0; i < I1; i += 1) {
        const plane: number[][] = [];
        for (let b = 0; b < r2; b += 1) {
            const row: number[] = [];
            for (let c = 0; c < r3; c += 1) {
                let sum = 0;
                for (let a = 0; a < r1; a += 1) sum += (G[a]?.[b]?.[c] ?? 0) * (A[i]?.[a] ?? 0);
                row.push(sum);
            }
            plane.push(row);
        }
        mode1.push(plane);
        yield frame(`Mode-1 product for i = ${i}: contract A row ${i} with the core.`, 1, "mode1", mode1, i);
        step += 1;
    }

    const mode2: number[][][] = [];
    for (let i = 0; i < I1; i += 1) {
        const plane: number[][] = [];
        for (let j = 0; j < I2; j += 1) {
            const row: number[] = [];
            for (let c = 0; c < r3; c += 1) {
                let sum = 0;
                for (let b = 0; b < r2; b += 1) sum += (mode1[i]?.[b]?.[c] ?? 0) * (B[j]?.[b] ?? 0);
                row.push(sum);
            }
            plane.push(row);
            yield frame(`Mode-2 product for (i, j) = (${i}, ${j}): contract B row ${j}.`, 2, "mode2", [...mode2, plane], i);
            step += 1;
        }
        mode2.push(plane);
    }

    const tensor: number[][][] = [];
    for (let i = 0; i < I1; i += 1) {
        const plane: number[][] = [];
        for (let j = 0; j < I2; j += 1) {
            const row: number[] = [];
            for (let k = 0; k < I3; k += 1) {
                let sum = 0;
                for (let c = 0; c < r3; c += 1) sum += (mode2[i]?.[j]?.[c] ?? 0) * (C[k]?.[c] ?? 0);
                row.push(sum);
            }
            plane.push(row);
            yield frame(`Mode-3 product for (i, j) = (${i}, ${j}): contract C into all k.`, 3, "mode3", [...tensor, plane], i);
            step += 1;
        }
        tensor.push(plane);
    }

    for (let i = 0; i < I1; i += 1) {
        yield frame(`Emit slice ${i} of the reconstructed tensor.`, 4, "slice", tensor, i, { slice: i });
        step += 1;
    }

    const rawOriginal = Array.isArray(task.original) ? task.original : null;
    let error = 0;
    if (rawOriginal) {
        for (let i = 0; i < I1; i += 1) {
            for (let j = 0; j < I2; j += 1) {
                for (let k = 0; k < I3; k += 1) {
                    const raw = rawOriginal[i]?.[j]?.[k];
                    const diff = (tensor[i]?.[j]?.[k] ?? 0) - (typeof raw === "number" ? raw : 0);
                    error += diff * diff;
                }
            }
        }
    }
    yield frame(
        rawOriginal
            ? `Compare with the original tensor: squared error ${error}.`
            : `No original tensor supplied; the reconstruction stands alone.`,
        5,
        "compare",
        tensor,
        -1,
        { error, hasOriginal: rawOriginal !== null },
    );
    step += 1;

    const storage = r1 * r2 * r3 + I1 * r1 + I2 * r2 + I3 * r3;
    const denseStorage = I1 * I2 * I3;
    yield frame(
        `Done: storage ${storage} numbers versus ${denseStorage} dense (${((100 * storage) / Math.max(1, denseStorage)).toFixed(0)}%).`,
        6,
        "done",
        tensor,
        -1,
        { tensor, error, storage, denseStorage, hasOriginal: rawOriginal !== null },
    );
}

/** The Tucker tensor module, registered with the engine. */
const module: AlgorithmModule = {
    id: "tucker-decomposition",
    name: "Tucker Tensor Decomposition",
    category: "data-structures",
    complexity: { time: "O(I1·I2·I3·r1·r2·r3)", space: "O(r1·r2·r3 + Σ I·r)" },
    defaultInput: {
        core: [
            [[1, 0], [0, 2]],
            [[0, 1], [1, 0]],
        ],
        factors: [
            [[1, 0], [0, 1], [1, 1]],
            [[1, 0, 1], [0, 1, 1]],
            [[1, 1], [1, -1]],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read core G (r1×r2×r3) and factors A (I1×r1), B (I2×r2), C (I3×r3)",
        "mode-1 product X[i][b][c] = sum over a of G[a][b][c] * A[i][a]",
        "mode-2 product Y[i][j][c] = sum over b of X[i][b][c] * B[j][b]",
        "mode-3 product T[i][j][k] = sum over c of Y[i][j][c] * C[k][c]",
        "emit each slice T[i][:][:] as a grid",
        "compare T with the original tensor when supplied",
        "done: report error and storage counts",
    ],
    education: {
        intuition:
            "A dense tensor has one number per index triple, but many tensors are close to a small multilinear combination of per-mode patterns. Tucker captures that by keeping a small core of interactions and one factor matrix per mode. Reconstructing an entry is a triple sum over the core weighted by the three factor rows, and computing the whole tensor is just three successive matrix multiplications along each mode.",
        invariants: [
            "The working tensor after mode-1 has shape (I1, r2, r3).",
            "After mode-2 it has shape (I1, I2, r3), and after mode-3 (I1, I2, I3).",
            "Each mode product is linear in the corresponding factor rows.",
        ],
        correctness:
            "Mode-n multiplication is associative across different modes, so applying them in any order yields the same reconstructed tensor. Expanding the three products gives exactly the defining triple sum, term by term. With full ranks the factors are invertible and the core is just the tensor expressed in a new basis, so nothing is lost; with lower ranks the representation is a projection and the squared error measures what was discarded.",
        complexityRationale:
            "The straightforward reconstruction sums over all rank triples for every output entry, O(I1·I2·I3·r1·r2·r3). Doing it as three mode products reuses partial sums and costs O(I1·I2·I3·(r1+r2+r3)). Storage is the core plus the factors, against the full product for the dense tensor.",
        uses: [
            "Compressing convolutional weights and higher-order data",
            "Multilinear latent-factor models in chemometrics",
            "Tensor network initialization and analysis",
        ],
        references: [
            "Tucker, Some Mathematical Notes on Three-Mode Factor Analysis, Psychometrika 1966",
            "Kolda and Bader, Tensor Decompositions and Applications, SIAM Review 2009",
        ],
        workedExample:
            "With a 1×1×1 core [[[2]]] and factors A = [[3]], B = [[4]], C = [[5]], the single entry is 2·3·4·5 = 120. If the core is the identity 2×2×2 and every factor is the identity, the reconstruction is the identity tensor exactly, which shows that full rank loses nothing.",
    },
};

export default module;
