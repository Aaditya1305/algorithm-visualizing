/**
 * gale-ryser-realization.ts – Gale-Ryser 0-1 Matrix Realization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given nonnegative row sums r and column sums c, decide whether a 0-1 matrix
 * with exactly those margins exists and, if so, build one. The constructive
 * form of the Gale-Ryser theorem is a greedy algorithm:
 *
 *   1. Sort rows by decreasing sum.
 *   2. For each row, put 1s in the columns with the largest remaining capacity.
 *
 * If every row can be placed, the result realizes the margins. If some row
 * runs out of positive capacity, no such matrix exists. The theorem also gives
 * the closed-form test: sum(r) = sum(c) and, for every k,
 * sum of the k largest r_i ≤ sum_j min(c_j, k).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m n log n + m n) – sorting columns per row plus filling
 *   Space: O(m n) for the matrix and O(n) for capacities
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The row being filled is YELLOW (comparing).
 *   - Cells chosen for a 1 are ORANGE (visited) then GREEN (sorted).
 *   - A row that cannot be placed is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A 0-1 matrix with the given margins exists iff the greedy succeeds.
 *   - Row and column sums must be nonnegative integers with equal totals.
 *   - The output is one realization; many matrices can share the same margins.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    rowSums?: number[];
    colSums?: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rowSums = (task.rowSums ?? [3, 2, 2, 1]).map((x) => Math.max(0, Math.floor(x)));
    const colSums = (task.colSums ?? [2, 2, 2, 2]).map((x) => Math.max(0, Math.floor(x)));
    const m = rowSums.length;
    const n = colSums.length;

    const matrix: number[][] = Array.from({ length: m }, () => Array<number>(n).fill(0));
    let caps: number[] = colSums.slice();

    const cells = (states: Map<string, EntityState>): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let row = 0; row < m; row += 1) {
            for (let col = 0; col < n; col += 1) {
                const id = `cell-${row}-${col}`;
                const value = matrix[row]?.[col] ?? 0;
                out.push({
                    id,
                    type: "cell",
                    label: String(value),
                    value,
                    state: states.get(id) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return out;
    };

    let step = 0;
    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: cells(states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "matrix",
            meta: {
                matrix: matrix.map((row) => row.slice()),
                capacities: caps.slice(),
                realizable: true,
                ...extra,
            },
        };
    };

    const totalRows = rowSums.reduce((s, x) => s + x, 0);
    const totalCols = colSums.reduce((s, x) => s + x, 0);
    yield frame(
        `Row total ${totalRows}, column total ${totalCols}: ${totalRows === totalCols ? "they agree" : "they differ, so no matrix exists"}.`,
        0,
        new Map(),
        { rowTotal: totalRows, colTotal: totalCols, realizable: totalRows === totalCols },
    );
    if (totalRows !== totalCols) {
        return;
    }

    const rowOrder = rowSums
        .map((_, i) => i)
        .sort((a, b) => (rowSums[b] ?? 0) - (rowSums[a] ?? 0) || a - b);
    yield frame(
        `Sort rows by decreasing sum: ${rowOrder.map((i) => `r${i}=${rowSums[i]}`).join(", ")}.`,
        1,
        new Map(),
    );

    for (const row of rowOrder) {
        const need = rowSums[row] ?? 0;
        const states = new Map<string, EntityState>();
        for (let col = 0; col < n; col += 1) {
            if ((matrix[row]?.[col] ?? 0) === 1) states.set(`cell-${row}-${col}`, "sorted");
        }
        yield frame(`Fill row ${row}, which needs ${need} ones.`, 2, states);

        const chosen = caps
            .map((cap, col) => ({ col, cap }))
            .sort((a, b) => b.cap - a.cap || a.col - b.col)
            .slice(0, Math.min(need, n))
            .map((entry) => entry.col);

        const pickStates = new Map(states);
        for (const col of chosen) pickStates.set(`cell-${row}-${col}`, "comparing");
        yield frame(
            `Row ${row}: pick columns with the largest remaining capacities: ${chosen.map((c) => `c${c}(${caps[c]})`).join(", ") || "none"}.`,
            3,
            pickStates,
        );

        const bad = need > n || chosen.length < need || chosen.some((col) => (caps[col] ?? 0) <= 0);
        if (!bad) {
            const placeStates = new Map(states);
            for (const col of chosen) {
                matrix[row]![col] = 1;
                caps[col] = (caps[col] ?? 0) - 1;
                placeStates.set(`cell-${row}-${col}`, "sorted");
            }
            yield frame(
                `Place 1s in row ${row} and decrement the chosen capacities.`,
                4,
                placeStates,
            );
            yield frame(
                `Capacity check for row ${row} passed – every chosen column had a free slot.`,
                5,
                placeStates,
            );
        } else {
            const failStates = new Map(states);
            for (const col of chosen) failStates.set(`cell-${row}-${col}`, "error");
            yield frame(
                `Row ${row} needs ${need} ones but only ${chosen.filter((c) => (caps[c] ?? 0) > 0).length} columns still have capacity – the margins are not realizable.`,
                5,
                failStates,
                { realizable: false },
            );
            return;
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (let row = 0; row < m; row += 1) {
        for (let col = 0; col < n; col += 1) {
            if ((matrix[row]?.[col] ?? 0) === 1) finalStates.set(`cell-${row}-${col}`, "sorted");
        }
    }
    yield frame(
        `Every row was placed – the matrix realizes the requested margins.`,
        6,
        finalStates,
        {
            realizable: true,
            matrixRowSums: matrix.map((row) => row.reduce((s, x) => s + x, 0)),
            matrixColSums: Array.from({ length: n }, (_, col) =>
                matrix.reduce((s, row) => s + (row[col] ?? 0), 0),
            ),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Rows with the largest demand are the hardest to satisfy, so handle them first and give them the columns that still have the most room. This greedy choice mirrors the exchange argument behind the Gale-Ryser theorem.",
        invariants: [
            "Placed ones never exceed a row sum or a column capacity.",
            "Remaining capacities equal the column sums minus the placed ones.",
            "Rows are processed in nonincreasing order of their sums.",
        ],
        correctness:
            "Gale-Ryser states that margins are realizable exactly when the totals match and the majorization inequalities hold. The greedy that fills the largest row into the largest capacities is the constructive proof of the sufficiency direction: if any matrix exists, swapping 1s to the fuller columns keeps a valid matrix, so the greedy never loses a solution. If it fails, no matrix can exist.",
        complexityRationale:
            "Filling m rows costs O(m n) for scanning cells, and sorting n capacities per row costs O(m n log n). The matrix uses O(m n) space and capacities O(n).",
        uses: [
            "Constructing contingency tables with fixed margins",
            "Randomized testing and balanced experimental designs",
            "Verifying bipartite degree sequences before matching",
        ],
        references: [
            "Gale, A theorem on flows in networks (1957)",
            "Ryser, Combinatorial properties of matrices of zeros and ones (1957)",
            "Brualdi and Ryser, Combinatorial Matrix Theory",
        ],
        workedExample:
            "Rows 3,2,2,1 and columns 2,2,2,2. The first row takes columns 0,1,2; the second takes 3 and 0; the third takes 1 and 2; the fourth takes 3. The result has every column sum equal to 2.",
    },
    id: "gale-ryser-realization",
    name: "Gale-Ryser Matrix Realization",
    category: "flow",
    complexity: { time: "O(m n log n)", space: "O(m n)" },
    defaultInput: {
        rowSums: [3, 2, 2, 1],
        colSums: [2, 2, 2, 2],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "if total row sum ≠ total column sum: report impossible",
        "sort rows by decreasing sum",
        "for each row in that order",
        "  pick the columns with the largest remaining capacity",
        "  place a 1 in each chosen cell and decrease its capacity",
        "  if a chosen capacity was already zero: stop, not realizable",
        "done: every row placed, so the matrix realizes the margins",
    ],
};

export default module;
