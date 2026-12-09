/**
 * product-quantization.ts - Product Quantization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Product quantization compresses high-dimensional vectors for nearest
 * neighbor search. The vector is split into m disjoint subvectors, and each
 * subspace keeps a small codebook of centroids. A vector is then stored as m
 * small integers, one centroid index per subspace, instead of its full
 * coordinates. Distances can be computed in the compressed domain: the
 * asymmetric distance between a query and a code sums the query-to-centroid
 * distances subspace by subspace.
 *
 * The visualization encodes a small database, reconstructs every vector from
 * its codes, and ranks the codes against a query.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Encode:          O(m · k · d) for m subspaces, k centroids, dimension d
 *   Asymmetric distance: O(m)
 *   Space:           O(m · k · d) codebooks + O(n · m) codes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is a database vector and each column a subspace.
 *   - A cell shows the chosen code c for that subspace.
 *   - The vector being encoded is GREEN (highlight); its active subspace is
 *     YELLOW (comparing); the query row sits at the bottom.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Reconstruction error only shrinks as the codebooks grow.
 *   - Codes are nearest-centroid indices, so ties keep the smallest index.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

function squared(a: number[], b: number[]): number {
    let total = 0;
    const length = Math.max(a.length, b.length);
    for (let i = 0; i < length; i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        total += diff * diff;
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vectors?: number[][]; codebooks?: number[][][]; query?: number[] } | null) ?? {};
    const rawCodebooks =
        Array.isArray(task.codebooks) && task.codebooks.length > 0
            ? task.codebooks
            : [
                  [[1, 2], [5, 6]],
                  [[3, 4], [7, 8]],
              ];
    const codebooks: number[][][] = rawCodebooks
        .slice(0, 3)
        .map((book) => book.slice(0, 4))
        .filter((book) => book.length > 0 && (book[0]?.length ?? 0) > 0);
    const safeCodebooks =
        codebooks.length > 0 ? codebooks : [[[0]]];
    const dims = safeCodebooks.map((book) => book[0]?.length ?? 1);
    const total = dims.reduce((sum, d) => sum + d, 0);

    const rawVectors =
        Array.isArray(task.vectors) && task.vectors.length > 0
            ? task.vectors
            : [[1, 2, 3, 4], [2, 1, 4, 3], [5, 6, 7, 8], [6, 5, 8, 7]];
    const vectors = rawVectors
        .slice(0, 6)
        .map((v) => Array.from({ length: total }, (_, k) => v[k] ?? 0));
    const rawQuery = Array.isArray(task.query) ? task.query : [1, 2, 3, 4];
    const query = Array.from({ length: total }, (_, k) => rawQuery[k] ?? 0);

    const codes: number[][] = vectors.map(() => []);
    const reconstructions: number[][] = vectors.map(() => []);
    const errors: number[] = [];
    const distances: number[] = [];
    let nearest = -1;
    let step = 0;

    const split = (v: number[], s: number): number[] => {
        const start = dims.slice(0, s).reduce((sum, d) => sum + d, 0);
        return v.slice(start, start + (dims[s] ?? 0));
    };

    const snapshot = (): VisualFrame["meta"] => ({
        codes: codes.map((c) => [...c]),
        reconstructed: reconstructions.map((r) => [...r]),
        errors: [...errors],
        distances: [...distances],
        nearest,
    });

    const cells = (activeVector: number, activeSubspace: number): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i < vectors.length; i += 1) {
            for (let s = 0; s < safeCodebooks.length; s += 1) {
                const code = codes[i]?.[s];
                out.push({
                    id: `v-${i}-${s}`,
                    type: "cell",
                    label: code === undefined ? "-" : `c${code}`,
                    value: code ?? -1,
                    state:
                        i === activeVector && s === activeSubspace
                            ? "comparing"
                            : i === activeVector
                              ? "highlight"
                              : "unvisited",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: s, kind: "vector" },
                });
            }
        }
        for (let s = 0; s < safeCodebooks.length; s += 1) {
            const sub = split(query, s);
            out.push({
                id: `q-${s}`,
                type: "cell",
                label: `q[${sub.join(",")}]`,
                value: sub.length,
                state: "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: vectors.length, col: s, kind: "query" },
            });
        }
        return out;
    };

    const frame = (
        description: string,
        line: number,
        activeVector: number,
        activeSubspace: number,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(activeVector, activeSubspace),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { ...snapshot(), ...extra },
    });

    yield frame(
        `Read ${safeCodebooks.length} codebooks with ${dims.join("+")} = ${total} dimensions and ${vectors.length} vectors.`,
        0,
        -1,
        -1,
        { phase: "init" },
    );
    step += 1;

    for (let i = 0; i < vectors.length; i += 1) {
        const v = vectors[i] ?? [];
        yield frame(`Encode vector ${i} = [${v.join(", ")}].`, 1, i, -1, { phase: "vector" });
        step += 1;

        yield frame(
            `Split into ${safeCodebooks.length} subvectors of sizes ${dims.join(", ")}.`,
            2,
            i,
            -1,
            { phase: "split" },
        );
        step += 1;

        codes[i] = [];
        for (let s = 0; s < safeCodebooks.length; s += 1) {
            const sub = split(v, s);
            const book = safeCodebooks[s] ?? [];
            const ds = book.map((centroid) => squared(sub, centroid));
            yield frame(
                `Subspace ${s}: distances to centroids [${ds.join(", ")}].`,
                3,
                i,
                s,
                { phase: "distances", distancesToCentroids: ds },
            );
            step += 1;

            let best = 0;
            for (let c = 1; c < ds.length; c += 1) {
                if ((ds[c] ?? Infinity) < (ds[best] ?? Infinity)) best = c;
            }
            codes[i]?.push(best);
            yield frame(`Subspace ${s}: keep centroid ${best} as the code.`, 4, i, s, {
                phase: "code",
                chosen: best,
            });
            step += 1;
        }

        reconstructions[i] = codes[i]?.flatMap((code, s) => safeCodebooks[s]?.[code] ?? []) ?? [];
        errors[i] = squared(v, reconstructions[i] ?? []);
        yield frame(
            `Store code (${(codes[i] ?? []).join(", ")}) and reconstruct [${(reconstructions[i] ?? []).join(", ")}], error ${errors[i]}.`,
            5,
            i,
            -1,
            { phase: "reconstruct" },
        );
        step += 1;
    }

    for (let i = 0; i < vectors.length; i += 1) {
        let distance = 0;
        (codes[i] ?? []).forEach((code, s) => {
            distance += squared(split(query, s), safeCodebooks[s]?.[code] ?? []);
        });
        distances[i] = distance;
        yield frame(
            `Asymmetric distance from the query to code ${i} is ${distance}.`,
            6,
            i,
            -1,
            { phase: "query" },
        );
        step += 1;
    }

    nearest = 0;
    for (let i = 1; i < distances.length; i += 1) {
        if ((distances[i] ?? Infinity) < (distances[nearest] ?? Infinity)) nearest = i;
    }

    yield frame(
        `Done: nearest code is ${nearest} at distance ${distances[nearest] ?? 0}; ${vectors.length * safeCodebooks.length} codes stored instead of full vectors.`,
        7,
        nearest,
        -1,
        { phase: "done" },
    );
}

/** The product quantization module, registered with the engine. */
const module: AlgorithmModule = {
    id: "product-quantization",
    name: "Product Quantization",
    category: "data-structures",
    complexity: { time: "O(m·k·d) encode", space: "O(m·k·d + n·m)" },
    defaultInput: {
        vectors: [[1, 2, 3, 4], [2, 1, 4, 3], [5, 6, 7, 8], [6, 5, 8, 7]],
        codebooks: [
            [[1, 2], [5, 6]],
            [[3, 4], [7, 8]],
        ],
        query: [1, 2, 3, 4],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the subvector codebooks and the database vectors",
        "for each database vector v",
        "split v into one subvector per codebook",
        "compute the squared distance from the subvector to every centroid",
        "keep the nearest centroid index as the code for that subspace",
        "store the code tuple and reconstruct v from its centroids",
        "for each code, sum query-to-centroid distances to get the asymmetric distance",
        "done: report codes, reconstruction errors, and the nearest neighbor",
    ],
    education: {
        intuition:
            "Comparing a query with millions of full vectors is expensive. Product quantization splits the space into independent subspaces and replaces each piece of a vector with the id of its nearest centroid. A vector becomes a short tuple of integers, and a distance becomes a sum of precomputed per-subspace distances, so both memory and comparison cost shrink dramatically.",
        invariants: [
            "Each code identifies one centroid in exactly one subspace.",
            "The reconstructed vector is the concatenation of the chosen centroids.",
            "The asymmetric distance sums nonnegative per-subspace squared distances.",
        ],
        correctness:
            "For a fixed code, the squared distance between the query and the reconstructed vector decomposes into a sum over disjoint coordinate blocks, and within block s the reconstructed coordinates are exactly centroid code_s. So summing query-to-centroid distances equals the true squared distance to the reconstruction. Choosing the nearest centroid per subspace minimizes each term independently, so the code minimizes reconstruction error for the given codebooks.",
        complexityRationale:
            "Encoding one vector compares each of its m subvectors with k centroids of dimension d_s, costing O(m·k·d) overall. A distance in the compressed domain touches m centroids, O(m). Codebooks hold m·k·d numbers and the database holds n·m codes.",
        uses: [
            "Billion-scale approximate nearest neighbor indexes",
            "Memory-constrained embedding stores",
            "Vector database compression combined with inverted lists",
        ],
        references: [
            "Jegou, Douze, and Schmid, Product Quantization for Nearest Neighbor Search, IEEE TPAMI 2011",
            "Gersho and Gray, Vector Quantization and Signal Compression",
        ],
        workedExample:
            "Splitting [1, 2, 3, 4] into [1, 2] and [3, 4] with codebooks {(1,2),(5,6)} and {(3,4),(7,8)} gives code (0, 0) and exact reconstruction. [2, 1, 4, 3] also codes to (0, 0) but reconstructs to [1, 2, 3, 4], so its error is 2² + 2² = 4, which is exactly the price of compression.",
    },
};

export default module;
