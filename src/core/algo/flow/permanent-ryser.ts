/**
 * permanent-ryser.ts – Permanent by Ryser's Formula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The permanent of an n×n matrix is the sum of products over all permutations,
 * per(A) = sum over pi of prod_i A[i][pi(i)]. It counts perfect matchings when
 * A is a 0/1 adjacency matrix, but unlike the determinant it has no signs, so
 * Gaussian elimination does not apply. Ryser's formula converts it into
 * inclusion-exclusion over column subsets:
 *
 *   per(A) = (-1)^n · sum over S of (-1)^|S| · prod_i (sum_{j in S} A[i][j])
 *
 * Enumerating all 2^n subsets gives an O(n·2^n) algorithm, far better than the
 * n! permutations of the definition.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 2^n) – 2^n subsets, each summing n rows over up to n columns
 *   Space: O(n²) for the matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix CELLS show the entries; columns in the current subset are YELLOW.
 *   - The subset, row product, and running total appear in extra cells.
 *   - The final total cell turns GREEN when the permanent is reported.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every subset contributes exactly once with the inclusion-exclusion sign.
 *   - For a 0/1 matrix the result is an integer count of perfect matchings.
 *   - A zero row forces the permanent to zero.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PermanentTask {
    matrix?: number[][];
}

/**
 * The Ryser-permanent generator.
 *
 * @param input `{ matrix }` – a square numeric matrix.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PermanentTask | null) ?? {};
    const raw = task.matrix ?? [
        [1, 1, 0, 0],
        [1, 0, 1, 0],
        [0, 1, 1, 1],
        [0, 0, 1, 1],
    ];
    const n = Math.max(1, raw.length);
    const matrix: number[][] = Array.from({ length: n }, (_, r) =>
        Array.from({ length: n }, (_, c) => raw[r]?.[c] ?? 0),
    );

    let step = 0;
    let maskLabel = "S = {}";
    let productLabel = "product = -";
    let totalLabel = "total = 0";
    let total = 0;
    const completedColumns = new Set<number>();

    const snap = (
        touched: Set<string>,
        message: string,
        line: number,
        maskColumns: Set<number> = new Set(),
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let r = 0; r < n; r += 1) {
            for (let c = 0; c < n; c += 1) {
                const cell = matrix[r]?.[c] ?? 0;
                const state: EntityState = touched.has(`m-${r}-${c}`)
                    ? "comparing"
                    : maskColumns.has(c)
                      ? "highlight"
                      : completedColumns.has(c)
                        ? "sorted"
                        : cell !== 0
                          ? "unvisited"
                          : "idle";
                entities.push({
                    id: `m-${r}-${c}`,
                    type: "cell" as const,
                    label: String(cell),
                    value: cell,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: r, col: c },
                });
            }
        }
        const extras: Array<[string, string, string]> = [
            ["mask", maskLabel, touched.has("mask") ? "comparing" : "unvisited"],
            ["product", productLabel, touched.has("product") ? "comparing" : "unvisited"],
            ["total", totalLabel, touched.has("total") ? "comparing" : "sorted"],
        ];
        extras.forEach(([id, label, state], index) => {
            entities.push({
                id: `extra-${id}`,
                type: "cell" as const,
                label,
                value: label,
                state: state as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: n, col: index },
            });
        });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: { subsets: (1 << n) - 1, total },
        };
        step += 1;
        return frame;
    };

    yield snap(
        new Set(),
        `Permanent of a ${n}×${n} matrix by Ryser's inclusion-exclusion formula.`,
        0,
    );

    for (let mask = 1; mask < 1 << n; mask += 1) {
        const columns = new Set<number>();
        for (let c = 0; c < n; c += 1) {
            if ((mask >> c) & 1) {
                columns.add(c);
                completedColumns.add(c);
            }
        }
        const columnList = [...columns];
        maskLabel = `S = {${columnList.join(", ")}}`;

        yield snap(
            new Set(["mask"]),
            `Subset ${columnList.length} of ${n}: S = {${columnList.join(", ")}}.`,
            1,
            columns,
        );

        const rowSums: number[] = [];
        for (let r = 0; r < n; r += 1) {
            let sum = 0;
            for (const c of columnList) {
                sum += matrix[r]?.[c] ?? 0;
            }
            rowSums.push(sum);
        }
        const rowTouched = new Set<string>();
        for (let r = 0; r < n; r += 1) {
            for (const c of columnList) {
                rowTouched.add(`m-${r}-${c}`);
            }
        }
        yield snap(rowTouched, `Row sums over S: [${rowSums.join(", ")}].`, 2, columns);

        const product = rowSums.reduce((accumulator, sum) => accumulator * sum, 1);
        productLabel = `product = ${product}`;
        yield snap(
            new Set(["product"]),
            `Multiply the row sums: product = ${product}.`,
            3,
            columns,
        );

        const signs = columnList.length % 2 === 0 ? 1 : -1;
        total += signs * product;
        totalLabel = `total = ${total}`;
        yield snap(
            new Set(["total"]),
            `Sign (-1)^|S| = ${signs > 0 ? "+1" : "-1"}; running total becomes ${total}.`,
            4,
            columns,
        );
    }

    const permanent = (n % 2 === 0 ? 1 : -1) * total;
    totalLabel = `permanent = ${permanent}`;
    // The sign conversion is its own step, cited before the closing report.
    yield snap(new Set(["total"]), `Final identity: per(A) = (-1)^${n} · total = ${permanent}.`, 5);
    yield snap(
        new Set(["total"]),
        `Done: permanent = ${permanent}${matrix.every((row) => row.every((v) => v === 0 || v === 1)) ? " (number of perfect matchings)" : ""}.`,
        6,
        new Set(),
    );
}

/** The Ryser-permanent module, registered with the engine. */
const module: AlgorithmModule = {
    id: "permanent-ryser",
    name: "Permanent by Ryser's Formula",
    category: "flow",
    complexity: { time: "O(n · 2^n)", space: "O(n²)" },
    defaultInput: {
        matrix: [
            [1, 1, 0, 0],
            [1, 0, 1, 0],
            [0, 1, 1, 1],
            [0, 0, 1, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "given an n×n matrix A, prepare a running total",
        "for each nonempty subset S of the columns",
        "compute for every row the sum of A[i][j] over j in S",
        "multiply those row sums together",
        "add (-1)^|S| times the product to the total",
        "the permanent is (-1)^n times the accumulated total",
        "done: report the permanent, the perfect-matching count for 0/1 A",
    ],
    education: {
        intuition:
            "The permanent sums signed-free permutation products, which is hard because no elimination is available. Ryser's formula trades the n! permutations for 2^n column subsets: for a fixed subset, every row independently picks a column from it, and inclusion-exclusion removes the choices that repeat or skip columns.",
        invariants: [
            "Each column subset is visited exactly once.",
            "The running total equals the partial inclusion-exclusion sum over visited subsets.",
            "The final sign (-1)^n converts the alternating sum into the permanent.",
        ],
        correctness:
            "Expanding the product of row sums over a subset S gives one term per function from rows to S. Inclusion-exclusion over S with sign (-1)^|S| keeps exactly the functions whose image is all n columns, that is, the permutations, each with coefficient one up to the global (-1)^n. Summing the matrix entries along those permutations leaves exactly the permanent.",
        complexityRationale:
            "There are 2^n - 1 nonempty subsets. For each, summing n rows over at most n columns and multiplying costs O(n²) in the naive form, or O(n·2^n) total when row sums are updated incrementally. Only the matrix and a few scalars are stored, O(n²) space.",
        uses: [
            "Counting perfect matchings in bipartite graphs",
            "Combinatorial identities and derangement-style counting",
            "Benchmarking exact #P-style counting on small instances",
        ],
        references: [
            "Ryser, Combinatorial Mathematics, 1963",
            "Van Lint and Wilson, A Course in Combinatorics, Chapter 7",
        ],
        workedExample:
            "For the 2×2 all-ones matrix, the subsets are {1}, {2}, {1,2}. Their signed products are -1, -1, and +4, so the total is 2 and the permanent is 2, matching the two permutations. For the identity matrix only the full subset survives with product 1, giving permanent 1.",
    },
};

export default module;
