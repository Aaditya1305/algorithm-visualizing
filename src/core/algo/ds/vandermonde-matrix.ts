/**
 * vandermonde-matrix.ts - Vandermonde Matrix
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Vandermonde matrix has row i equal to the powers 1, x_i, x_i², ..., of a
 * point x_i. Multiplying it by a coefficient vector evaluates one polynomial
 * at every point, and its determinant is the product of pairwise differences.
 * Each row is a geometric progression, so a row costs O(1) to walk even
 * though the full matrix has n times m entries.
 *
 * The visualization fills the matrix row by row and evaluates the polynomial
 * with Horner's rule, one multiply and add per entry.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build matrix:     O(n·m)
 *   Evaluate:         O(n·m) naively, O(n log² n) with fast multipoint evaluation
 *   Space:            O(n·m)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The matrix is a grid of cells; cell (i, j) shows x_i raised to j.
 *   - The row being evaluated is GREEN (highlight).
 *   - The cell used by the current Horner step is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Row i is fully determined by the single number x_i.
 *   - The matrix is invertible exactly when the points are distinct.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[]; coefficients?: number[] } | null) ?? {};
    const points = (
        Array.isArray(task.points) && task.points.length > 0 ? task.points : [2, -1, 3, 0]
    ).slice(0, 4);
    const coefficients = (
        Array.isArray(task.coefficients) && task.coefficients.length > 0
            ? task.coefficients
            : [1, -2, 0, 3]
    ).slice(0, 5);
    const n = points.length;
    const m = coefficients.length;
    const matrix: number[][] = points.map((x) => Array.from({ length: m }, (_, j) => x ** j));
    const evaluations: number[] = [];
    let step = 0;

    const cells = (rowIndex: number | null, columnIndex: number | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            for (let j = 0; j < m; j += 1) {
                const state: EntityState =
                    rowIndex === i && columnIndex === j
                        ? "comparing"
                        : rowIndex === i
                          ? "highlight"
                          : "unvisited";
                out.push({
                    id: `cell-${i}-${j}`,
                    type: "cell",
                    label: String(matrix[i]?.[j] ?? 0),
                    value: matrix[i]?.[j] ?? 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j },
                });
            }
        }
        return out;
    };

    const frame = (
        description: string,
        line: number,
        meta: VisualFrame["meta"],
        rowIndex: number | null = null,
        columnIndex: number | null = null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(rowIndex, columnIndex),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        `Read ${n} points [${points.join(", ")}] and ${m} coefficients [${coefficients.join(", ")}].`,
        0,
        { evaluations: [...evaluations], matrix, phase: "init", point: -1, column: -1 },
    );
    step += 1;

    for (let i = 0; i < n; i += 1) {
        const x = points[i] ?? 0;
        yield frame(
            `Evaluate the polynomial at point x_${i} = ${x}.`,
            1,
            { evaluations: [...evaluations], matrix, phase: "point", point: i, column: -1 },
            i,
            null,
        );
        step += 1;

        let acc = coefficients[m - 1] ?? 0;
        yield frame(
            `Start Horner with the leading coefficient ${acc}.`,
            2,
            { evaluations: [...evaluations], matrix, phase: "leading", point: i, column: m - 1 },
            i,
            m - 1,
        );
        step += 1;

        for (let j = m - 2; j >= 0; j -= 1) {
            acc = acc * x + (coefficients[j] ?? 0);
            yield frame(
                `acc = acc × ${x} + ${coefficients[j] ?? 0} = ${acc}.`,
                3,
                { evaluations: [...evaluations], matrix, phase: "horner", point: i, column: j },
                i,
                j,
            );
            step += 1;
        }

        evaluations.push(acc);
        yield frame(
            `Store p(${x}) = ${acc} in row ${i}.`,
            4,
            { evaluations: [...evaluations], matrix, phase: "store", point: i, column: 0 },
            i,
            0,
        );
        step += 1;
    }

    for (let i = 0; i < n; i += 1) {
        const x = points[i] ?? 0;
        yield frame(
            `Row ${i} is the geometric sequence of x_${i} = ${x}: [${(matrix[i] ?? []).join(", ")}].`,
            5,
            { evaluations: [...evaluations], matrix, phase: "geometric", point: i, column: -1 },
            i,
            null,
        );
        step += 1;
    }

    yield frame(
        `Done: p(x) = [${evaluations.join(", ")}] at the given points; the matrix is invertible iff all points differ.`,
        6,
        { evaluations: [...evaluations], matrix, phase: "done", point: -1, column: -1 },
    );
}

/** The Vandermonde matrix module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vandermonde-matrix",
    name: "Vandermonde Matrix",
    category: "data-structures",
    complexity: { time: "O(n·m) evaluate", space: "O(n·m)" },
    defaultInput: { points: [2, -1, 3, 0], coefficients: [1, -2, 0, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "read points x_0..x_{n-1} and coefficients c_0..c_{m-1}",
        "for each point x_i",
        "set acc to the leading coefficient c_{m-1}",
        "for j from m-2 down to 0: acc = acc * x_i + c_j",
        "store the evaluation p(x_i) = acc",
        "fill matrix entry V[i][j] = x_i^j as a geometric row",
        "done: return all evaluations and the Vandermonde matrix",
    ],
    education: {
        intuition:
            "Powers of a single number form a geometric row. A Vandermonde matrix stacks one such row per point, so it encodes polynomial evaluation: coefficient vector in, all values out. Horner's rule walks a row from the highest power down, carrying a running value that needs only one multiply and one add per coefficient.",
        invariants: [
            "Entry (i, j) equals x_i raised to j.",
            "After processing coefficient j, acc equals the partial polynomial using coefficients j..m-1.",
            "Consecutive entries in a row have a constant ratio x_i.",
        ],
        correctness:
            "Horner maintains that acc = c_j + x(c_{j+1} + x(...)). When j reaches 0 the accumulator is exactly the polynomial evaluated at x. Because row i holds the powers of x_i, the matrix-vector product equals the same evaluations, so the two views agree.",
        complexityRationale:
            "Each row has m entries, so building the matrix or evaluating Horner at all n points costs O(n·m). The matrix itself needs n·m cells. Fast multipoint evaluation builds a product tree and interpolates in O(n log² n) when the degrees are comparable.",
        uses: [
            "Polynomial evaluation and interpolation",
            "Error-correcting codes such as Reed-Solomon",
            "Secret sharing and pseudorandom generators",
        ],
        references: [
            "Golub and Van Loan, Matrix Computations, Section 4.6",
            "Knuth, The Art of Computer Programming, Volume 2, Section 4.6",
        ],
        workedExample:
            "For points [2, -1] and coefficients [1, 0, 3] the polynomial is 1 + 3x². Horner at x = 2 starts at 3, computes 3·2 + 0 = 6, then 6·2 + 1 = 13, which matches 1 + 3·4. At x = -1 it gives 3·(-1) + 0 = -3, then -3·(-1) + 1 = 4, matching 1 + 3·1.",
    },
};

export default module;
