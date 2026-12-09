/**
 * delannoy-numbers.ts - Delannoy Numbers.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Delannoy number D(m, n) counts the lattice paths from (0, 0) to (m, n)
 * that use only steps right (1, 0), up (0, 1), and diagonal (1, 1). Filling the
 * table with the recurrence D(i, j) = D(i-1, j) + D(i, j-1) + D(i-1, j-1)
 * computes all of them up to the requested corner.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * n)
 *   Space: O(m * n) for the table (O(n) with a rolling row)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being computed is YELLOW (comparing).
 *   - Its three contributing neighbors are PINK (highlight).
 *   - Finished cells are GREEN once the whole table is filled.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Render the table as grid cells.
 *
 * @param table The current values.
 * @param highlight Cell keys to highlight.
 * @param active The cell currently being computed.
 * @param done Whether the whole table is finished.
 * @returns Cell entities.
 */
function grid(
    table: number[][],
    highlight: Set<string> = new Set(),
    active = "",
    done = false,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        for (let col = 0; col < (table[row]?.length ?? 0); col += 1) {
            const key = `${row}-${col}`;
            const value = table[row]?.[col] ?? 0;
            const state: EntityState = done
                ? "sorted"
                : key === active
                  ? "comparing"
                  : highlight.has(key)
                    ? "highlight"
                    : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: `${value}`,
                value,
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
    const task = (input as { m?: number; n?: number } | null) ?? {};
    const clamp = (value: number | undefined, fallback: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(0, Math.min(12, Math.trunc(value)))
            : fallback;
    const m = clamp(task.m, 5);
    const n = clamp(task.n, 5);

    const table: number[][] = [];
    for (let i = 0; i <= m; i += 1) table.push(new Array<number>(n + 1).fill(0));

    let step = 0;

    // Initialize the first row and column.
    for (let i = 0; i <= m; i += 1) {
        const row = table[i];
        if (row) row[0] = 1;
    }
    for (let j = 0; j <= n; j += 1) {
        const row = table[0];
        if (row) row[j] = 1;
    }

    yield {
        stepNumber: step,
        entities: grid(table),
        edges: [],
        description: `Path counts on a ${m} by ${n} lattice; the axes start at 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: m + 1, cols: n + 1, m, n },
    };
    step += 1;

    for (let i = 1; i <= m; i += 1) {
        yield {
            stepNumber: step,
            entities: grid(table),
            edges: [],
            description: `Start row ${i}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: m + 1, cols: n + 1, row: i },
        };
        step += 1;

        for (let j = 1; j <= n; j += 1) {
            const above = `${i - 1}-${j}`;
            const left = `${i}-${j - 1}`;
            const diagonal = `${i - 1}-${j - 1}`;
            const contributors = new Set([above, left, diagonal]);

            yield {
                stepNumber: step,
                entities: grid(table, contributors, `${i}-${j}`),
                edges: [],
                description: `D(${i}, ${j}) takes the cells above, left, and diagonal.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { rows: m + 1, cols: n + 1, row: i, col: j },
            };
            step += 1;

            const value =
                (table[i - 1]?.[j] ?? 0) +
                (table[i]?.[j - 1] ?? 0) +
                (table[i - 1]?.[j - 1] ?? 0);
            const row = table[i];
            if (row) row[j] = value;

            yield {
                stepNumber: step,
                entities: grid(table, contributors, `${i}-${j}`),
                edges: [],
                description: `D(${i}, ${j}) = ${value}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows: m + 1, cols: n + 1, row: i, col: j, value },
            };
            step += 1;
        }
    }

    const result = table[m]?.[n] ?? 0;
    yield {
        stepNumber: step,
        entities: grid(table, new Set(), "", true),
        edges: [],
        description: `The Delannoy number D(${m}, ${n}) is ${result}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: m + 1, cols: n + 1, m, n, value: result },
    };
}

const module: AlgorithmModule = {
    id: "delannoy-numbers",
    name: "Delannoy Numbers",
    category: "math",
    complexity: { time: "O(m n)", space: "O(m n)" },
    defaultInput: { m: 5, n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the first row and first column to 1",
        "visit the remaining cells row by row",
        "read the neighbors above, left, and diagonal",
        "set the cell to the sum of those three values",
        "return the bottom-right cell",
    ],
    education: {
        intuition:
            "Counting paths that may also move diagonally is like Pascal's triangle with one extra term. Each cell is reached from three neighbors, so its count is their sum, and the table fills up like a small weather map of possibilities.",
        invariants: [
            "Every cell holds the number of paths from the origin to that cell.",
            "The first row and column stay 1, since there is only one axis-aligned path.",
            "After row i is processed, all cells with row at most i are final.",
        ],
        correctness:
            "Every path to (i, j) ends with exactly one of the three allowed steps, and removing that last step leaves a path to one of the three predecessors. Those path sets are disjoint, so the count is the sum of the three neighbor counts. Induction over the table order proves every cell is correct.",
        complexityRationale:
            "There are (m+1)(n+1) cells and each is computed with constant work, so the running time is O(m n). Keeping the whole table costs O(m n) space, though only the previous row is needed for the value itself.",
        uses: [
            "Counting lattice paths with diagonal moves",
            "Weighted sums of central binomial coefficients",
            "Default models in physics and combinatorics problems",
        ],
        references: [
            "Delannoy, Emploi de l'échiquier pour la solution de problèmes numériques, 1891",
            "Sloane, OEIS A008288, Delannoy numbers",
        ],
        workedExample:
            "On a 2 by 2 lattice the table is 1 1 1 / 1 3 5 / 1 5 13, so D(2, 2) = 13 paths, matching the direct count of 13 step sequences.",
    },
};

export default module;
