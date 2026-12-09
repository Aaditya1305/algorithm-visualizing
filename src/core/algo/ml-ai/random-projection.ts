/**
 * random-projection.ts - Random Projection (Johnson-Lindenstrauss)
 *
 * Random projection embeds d-dimensional points into k dimensions with a
 * random matrix R whose entries are Gaussian with variance 1/k. For each point
 * x the embedding is z = R^T x, that is z[j] = sum over l of x[l] * R[l][j].
 *
 * The Johnson-Lindenstrauss lemma says that for k on the order of
 * log(n) / epsilon^2 the pairwise distances between n points are preserved up
 * to a factor of 1 +- epsilon with high probability. Because the matrix is
 * random, the projection is data independent: it can be fixed once and applied
 * to any point, which makes it useful for sketching and approximate nearest
 * neighbors.
 *
 * Every random draw is seeded, so a given seed always produces the same frames.
 *
 * Time O(n d k); space O(d k + n k).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Small, fast, seedable 32-bit generator. */
export function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A d-by-k Gaussian matrix scaled by 1/sqrt(k), fully determined by the seed. */
export function gaussianMatrix(seed: number, d: number, k: number): number[][] {
    const rand = mulberry32(seed);
    const scale = k > 0 ? 1 / Math.sqrt(k) : 1;
    const matrix: number[][] = [];
    for (let l = 0; l < d; l += 1) {
        const row: number[] = [];
        for (let j = 0; j < k; j += 1) {
            const u1 = Math.max(rand(), 1e-12);
            const u2 = rand();
            const gaussian = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
            row.push(gaussian * scale);
        }
        matrix.push(row);
    }
    return matrix;
}

/** Project points through the matrix: z[i][j] = sum over l of points[i][l] * matrix[l][j]. */
export function projectPoints(points: number[][], matrix: number[][]): number[][] {
    const d = matrix.length;
    const k = matrix[0]?.length ?? 0;
    return points.map((point) => {
        const projected: number[] = [];
        for (let j = 0; j < k; j += 1) {
            let sum = 0;
            for (let l = 0; l < d; l += 1) {
                sum += (point[l] ?? 0) * (matrix[l]?.[j] ?? 0);
            }
            projected.push(sum);
        }
        return projected;
    });
}

/** Build the projected-coordinate table, revealing rows up to `visibleRows`. */
function makeCells(projected: number[][], k: number, visibleRows: number, activeRow: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < projected.length; row += 1) {
        for (let col = 0; col < k; col += 1) {
            const shown = row < visibleRows;
            let state: EntityState = "idle";
            if (shown) state = row === activeRow ? "comparing" : "sorted";
            const value = (projected[row]?.[col] as number) ?? 0;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: shown ? `z${col + 1} ${value.toFixed(4)}` : `z${col + 1} ?`,
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][]; dimensions?: number; seed?: number } | null) ?? {};
    const rawPoints = Array.isArray(task.points)
        ? task.points.filter((p): p is number[] => Array.isArray(p) && p.every((v) => Number.isFinite(v)))
        : [];
    const points = rawPoints.length > 0 ? rawPoints : [[1, 0, 0], [0, 2, 0], [1, 1, 1], [2, -1, 0.5]];
    const d = points[0]?.length ?? 0;
    const requested = typeof task.dimensions === "number" ? Math.floor(task.dimensions) : 2;
    const k = Math.max(1, Math.min(requested, Math.max(1, d + 4)));
    const seed = typeof task.seed === "number" ? task.seed : 12345;

    const matrix = gaussianMatrix(seed, d, k);
    const projected = projectPoints(points, matrix);
    const metaBase = { seed, d, k, points };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(projected, k, 0, -1),
        edges: [],
        description: `Read ${points.length} points in ${d} dimensions and target ${k} dimensions with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase, matrix },
    };
    step += 1;

    for (let j = 0; j < k; j += 1) {
        const column = matrix.map((row) => row[j] ?? 0);
        yield {
            stepNumber: step,
            entities: makeCells(projected, k, 0, -1),
            edges: [],
            description: `Output dimension ${j + 1}: Gaussian vector [${column.map((v) => v.toFixed(3)).join(", ")}] scaled by 1/sqrt(${k}).`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...metaBase, matrix, column: j },
        };
        step += 1;
    }

    for (let i = 0; i < points.length; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(projected, k, i, i),
            edges: [],
            description: `Point ${i + 1}: compute ${k} dot products with the projection vectors.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...metaBase, matrix, point: i },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(projected, k, i + 1, i),
            edges: [],
            description: `Store the projected point [${(projected[i] ?? []).map((v) => v.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...metaBase, matrix, point: i },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(projected, k, points.length, -1),
        edges: [],
        description: `Done: ${points.length} points projected from ${d} to ${k} dimensions.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...metaBase, matrix, projected },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "High-dimensional data is expensive, but most of what you care about is distances between points. A random linear map into fewer dimensions squashes everything, yet with high probability it keeps every pairwise distance nearly intact, because a random direction captures a fixed fraction of any vector's length in expectation. You trade exact coordinates for a cheap, data-independent sketch that still answers near-neighbor questions well.",
        invariants: [
            "The projection is linear: projecting a sum equals summing the projections.",
            "Each entry of the projection matrix is Gaussian with variance 1/k.",
            "In expectation over the random matrix, the squared length of a projected vector equals its original squared length.",
        ],
        correctness:
            "For a fixed vector x, the squared norm of R^T x is a weighted sum of k independent chi-square-like quantities whose expectation is the sum of the entries of x squared, because each column of R has independent unit-variance entries scaled by 1/k. Concentration around that expectation gives the Johnson-Lindenstrauss guarantee: the probability of a relative distortion larger than epsilon decays exponentially in k epsilon^2. Applying the same argument to the difference of two points preserves their distance, and a union bound over all pairs yields the lemma. The seeded generator makes each run reproducible.",
        complexityRationale:
            "The projection is a dense matrix product, n points times d inputs times k outputs, so it costs O(n d k) time. Storing the matrix and the projected table costs O(d k + n k) space, independent of how many points could arrive.",
        uses: [
            "Approximate nearest-neighbor search in high dimensions",
            "Sketching features before clustering or classification",
            "Compressing embeddings while preserving cosine or Euclidean structure",
        ],
        references: [
            "W. B. Johnson and J. Lindenstrauss, Extensions of Lipschitz Mappings into a Hilbert Space, Contemporary Mathematics, 1984",
            "S. Dasgupta and A. Gupta, An Elementary Proof of a Theorem of Johnson and Lindenstrauss, Random Structures and Algorithms, 2003",
            "E. Bingham and H. Mannila, Random Projection in Dimensionality Reduction, KDD 2001",
        ],
        workedExample:
            "With the point (1, 0, 0) and a 3-by-2 matrix, the projection is just the first row of the matrix. Its expected squared length is one, the same as the original point, though a single draw may be somewhat shorter or longer. Averaging over many seeds converges to the original length.",
    },
    id: "random-projection",
    name: "Random Projection",
    category: "ml-ai",
    complexity: { time: "O(n d k)", space: "O(d k + n k)" },
    defaultInput: { points: [[1, 0, 0], [0, 2, 0], [1, 1, 1], [2, -1, 0.5]], dimensions: 2, seed: 12345 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the points and the target dimension k",
        "for each output dimension j draw a d-dimensional Gaussian vector r[j] and scale by 1/sqrt(k)",
        "for each point x compute the projection z[j] = dot(x, r[j])",
        "store the projected point",
        "done: report the projected coordinates",
    ],
};

export default module;
