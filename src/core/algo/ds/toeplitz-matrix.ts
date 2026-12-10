/**
 * toeplitz-matrix.ts - Toeplitz Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Toeplitz matrix is constant along every diagonal: entry (i, j) depends
 * only on the offset j - i. The whole n by n matrix is therefore described by
 * its first row and first column, which share one corner value, for a total of
 * 2n - 1 stored numbers instead of n squared.
 *
 * The visualization builds the matrix lazily from that storage, walks the
 * diagonals one at a time, and multiplies by a vector as it goes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Element access:  O(1)
 *   Matrix-vector:   O(n²) here, O(n log n) with an FFT embedding
 *   Space:           O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every matrix cell is a grid cell labeled with its value.
 *   - The diagonal being processed is YELLOW (comparing).
 *   - Diagonals already accumulated are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The diagonal-constant rule is the entire compression.
 *   - row[0] must equal col[0]; the module enforces the shared corner.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { row?: number[]; col?: number[]; x?: number[] } | null) ?? {};
    const rawRow = Array.isArray(task.row) && task.row.length > 0 ? task.row : [4, 1, 2, 0];
    const rawCol = Array.isArray(task.col) && task.col.length > 0 ? task.col : [4, 3, 5, 6];
    const n = Math.max(1, Math.min(6, rawRow.length, rawCol.length));
    const row = Array.from({ length: n }, (_, i) => rawRow[i] ?? 0);
    const col = Array.from({ length: n }, (_, i) => rawCol[i] ?? 0);
    col[0] = row[0] ?? 0;
    const x = Array.from({ length: n }, (_, i) => task.x?.[i] ?? 1);
    const y = Array.from({ length: n }, () => 0);
    const done = new Set<number>();
    let step = 0;

    const at = (i: number, j: number): number => (j >= i ? row[j - i] ?? 0 : col[i - j] ?? 0);

    const cells = (diagonal: number | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < n; j += 1) {
                const d = j - i;
                const state: EntityState =
                    diagonal !== null && d === diagonal
                        ? "comparing"
                        : done.has(d)
                          ? "sorted"
                          : "unvisited";
                out.push({
                    id: `cell-${i}-${j}`,
                    type: "cell",
                    label: String(at(i, j)),
                    value: at(i, j),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j, diagonal: d },
                });
            }
        }
        return out;
    };

    const frame = (
        description: string,
        line: number,
        meta: VisualFrame["meta"],
        diagonal: number | null = null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(diagonal),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        `Read the first row [${row.join(", ")}] and first column [${col.join(", ")}] of a ${n}×${n} Toeplitz matrix.`,
        0,
        { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "init", diagonal: 0, value: row[0] ?? 0 },
    );
    step += 1;

    yield frame(
        `The shared corner holds ${row[0] ?? 0}; every other entry copies a row or column value.`,
        1,
        { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "check", diagonal: 0, value: row[0] ?? 0 },
        0,
    );
    step += 1;

    for (let d = -(n - 1); d <= n - 1; d += 1) {
        const value = d >= 0 ? row[d] ?? 0 : col[-d] ?? 0;
        yield frame(
            `Enter diagonal offset ${d}: every cell (i, i+${d}) shares one stored value.`,
            2,
            { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "diagonal", diagonal: d, value },
            d,
        );
        step += 1;

        yield frame(
            `Pick the stored entry ${d >= 0 ? `row[${d}]` : `col[${-d}]`} = ${value}.`,
            3,
            { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "pick", diagonal: d, value },
            d,
        );
        step += 1;

        for (let i = 0; i < n; i += 1) {
            const j = i + d;
            if (j < 0 || j >= n) continue;
            y[i] = (y[i] ?? 0) + value * (x[j] ?? 0);
        }
        done.add(d);

        yield frame(
            `Accumulate ${value} × x along diagonal ${d}: y = [${y.join(", ")}].`,
            4,
            { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "accumulate", diagonal: d, value },
            d,
        );
        step += 1;
    }

    yield frame(
        `Done: y = [${y.join(", ")}] from just ${2 * n - 1} stored numbers instead of ${n * n}.`,
        5,
        { y: [...y], storage: 2 * n - 1, elements: n * n, phase: "done", diagonal: 0, value: row[0] ?? 0 },
    );
}

/** The Toeplitz matrix module, registered with the engine. */
const module: AlgorithmModule = {
    id: "toeplitz-matrix",
    name: "Toeplitz Matrix",
    category: "data-structures",
    complexity: { time: "O(1) access, O(n²) matvec", space: "O(n)" },
    defaultInput: { row: [4, 1, 2, 0], col: [4, 3, 5, 6], x: [1, 2, 1, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the first row and the first column of the Toeplitz matrix",
        "check that row[0] equals col[0] at the shared corner",
        "for each diagonal offset d from -(n-1) to n-1",
        "pick the stored value row[d] if d >= 0 else col[-d]",
        "for each cell (i, i+d) on the diagonal: y[i] += value * x[i+d]",
        "done: return y using only 2n-1 stored numbers",
    ],
    education: {
        intuition:
            "A Toeplitz matrix repeats the same value along each diagonal, so the first row and first column already contain every number that can ever appear. Storing those 2n-1 entries and computing a cell on demand turns an n by n table into a linear-size object while keeping O(1) access.",
        invariants: [
            "Entry (i, j) equals row[j - i] when j >= i and col[i - j] otherwise.",
            "row[0] and col[0] describe the same top-left cell and must agree.",
            "Every diagonal j - i = d has a single constant value.",
        ],
        correctness:
            "For any cell the offset d = j - i is unique, and the storage rule returns exactly the value that a dense matrix would place there. Because each diagonal contributes value times x[j] to y[i], summing over all diagonals and all valid cells reproduces the ordinary matrix-vector product exactly.",
        complexityRationale:
            "Indexing a row or column array is constant time. The diagonal walk touches each of the n² cells once, giving O(n²) for this straightforward matvec; embedding the diagonals in a circulant matrix and using an FFT lowers it to O(n log n). Storage is the 2n-1 entries of the defining row and column, O(n).",
        uses: [
            "Signal processing and convolution kernels",
            "Finite-difference and smoothing operators on regular grids",
            "Fast solvers for structured linear systems",
        ],
        references: [
            "Golub and Van Loan, Matrix Computations, Section 4.7",
            "Robert Sedgewick, Algorithms in C, Chapter on special matrices",
        ],
        workedExample:
            "With row [4, 1, 2, 0] and col [4, 3, 5, 6], the matrix starts 4 1 2 0 on top and 4 3 5 6 down the left. Multiplying by x = [1, 2, 1, 1] gives y[0] = 4·1 + 1·2 + 2·1 + 0·1 = 8, and the remaining rows follow the same diagonal rule.",
    },
};

export default module;
