/**
 * mood-median-test.ts - Mood's Median Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mood's median test asks whether several groups share the same median. It
 * pools every observation, finds the grand median, and counts how many values
 * in each group fall above it or at or below it. Those counts form a
 * contingency table, and a chi-square statistic compares each cell against the
 * count expected from the row and column totals.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N log N) to sort the pooled sample of N values
 *   Space: O(N) for the pooled copy and O(g) for the table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per group with columns for above and at or below.
 *   - Rows reveal in order; expected counts and contributions fill in after.
 *   - meta carries the median, observed and expected tables, and chi-square.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Median of a numeric list, averaging the two middle values when even. */
function medianOf(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return sorted[mid] ?? 0;
    }
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Build the two-column grid for the current phase. */
function makeCells(
    observed: number[][],
    expected: number[][],
    contributions: number[][],
    revealed: number,
    phase: "reveal" | "expected" | "chi" | "final",
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < observed.length; row += 1) {
        for (let col = 0; col < 2; col += 1) {
            const o = observed[row]?.[col] ?? 0;
            const e = expected[row]?.[col] ?? 0;
            const contribution = contributions[row]?.[col] ?? 0;
            let label = "?";
            let state: EntityState = "idle";
            if (phase === "reveal") {
                if (row < revealed) {
                    label = String(o);
                    state = "sorted";
                } else if (row === revealed) {
                    label = String(o);
                    state = "comparing";
                }
            } else if (phase === "expected") {
                label = `${o}|${e.toFixed(2)}`;
                state = "comparing";
            } else if (phase === "chi") {
                label = `${o}:${contribution.toFixed(2)}`;
                state = "active";
            } else {
                label = `${o}|${e.toFixed(2)}`;
                state = "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: o,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, observed: o, expected: Number(e.toFixed(4)), contribution: Number(contribution.toFixed(4)) },
            });
        }
    }
    return cells;
}

/** The Mood median test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { groups?: number[][] } | null) ?? {};
    const rawGroups = Array.isArray(task.groups) && task.groups.length > 0
        ? task.groups
        : [
              [1, 2, 3, 4, 5],
              [3, 4, 5, 6, 7],
              [2, 3, 3, 4],
          ];
    const groups = rawGroups
        .filter((group) => Array.isArray(group) && group.length > 0)
        .map((group) => group.map((value) => Number(value)).filter((value) => Number.isFinite(value)));
    const nonEmpty = groups.filter((group) => group.length > 0);

    const pooled = nonEmpty.flat();
    const median = medianOf(pooled);
    const total = pooled.length;
    const observed: number[][] = nonEmpty.map((group) => {
        const above = group.filter((value) => value > median).length;
        return [above, group.length - above];
    });
    const rowTotals = observed.map((row) => (row[0] ?? 0) + (row[1] ?? 0));
    const colTotals = [0, 0];
    for (const row of observed) {
        colTotals[0] = (colTotals[0] ?? 0) + (row[0] ?? 0);
        colTotals[1] = (colTotals[1] ?? 0) + (row[1] ?? 0);
    }
    const expected: number[][] = observed.map((row, r) =>
        row.map((_value, c) => (total > 0 ? ((rowTotals[r] ?? 0) * (colTotals[c] ?? 0)) / total : 0)),
    );
    const contributions: number[][] = observed.map((row, r) =>
        row.map((o, c) => {
            const e = expected[r]?.[c] ?? 0;
            return e > 0 ? ((o - e) * (o - e)) / e : 0;
        }),
    );
    const chiSquare = contributions.flat().reduce((sum, value) => sum + value, 0);
    const df = Math.max(0, nonEmpty.length - 1);

    let step = 0;
    const baseMeta = {
        rows: nonEmpty.length,
        cols: 2,
        median,
        groupCount: nonEmpty.length,
        n: total,
    };

    yield {
        stepNumber: step,
        entities: makeCells(observed, expected, contributions, 0, "reveal"),
        edges: [],
        description: `Pooled median of ${total} observations is ${median}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, observed: [], expected: [], chiSquare: 0, df: 0 },
    };
    step += 1;

    for (let g = 0; g < nonEmpty.length; g += 1) {
        const row = observed[g] ?? [0, 0];
        yield {
            stepNumber: step,
            entities: makeCells(observed, expected, contributions, g, "reveal"),
            edges: [],
            description: `Group ${g + 1}: ${row[0] ?? 0} above the median and ${row[1] ?? 0} at or below it.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { ...baseMeta, observed: observed.slice(0, g + 1), expected: [], chiSquare: 0, df: 0 },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(observed, expected, contributions, g + 1, "reveal"),
            edges: [],
            description: `Place group ${g + 1} into row ${g + 1} of the contingency table.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...baseMeta, observed: observed.slice(0, g + 1), expected: [], chiSquare: 0, df: 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(observed, expected, contributions, nonEmpty.length, "expected"),
        edges: [],
        description: `Expected count in each cell is row total times column total over ${total}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...baseMeta, observed, expected, chiSquare: 0, df: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observed, expected, contributions, nonEmpty.length, "chi"),
        edges: [],
        description: `Sum (observed - expected)^2 / expected over all cells gives chi-square ${chiSquare.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...baseMeta, observed, expected, contributions, chiSquare, df: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observed, expected, contributions, nonEmpty.length, "chi"),
        edges: [],
        description: `Degrees of freedom are (${nonEmpty.length} - 1) times (2 - 1) = ${df}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...baseMeta, observed, expected, contributions, chiSquare, df },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(observed, expected, contributions, nonEmpty.length, "final"),
        edges: [],
        description: `Done: chi-square ${chiSquare.toFixed(4)} with ${df} degrees of freedom.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...baseMeta, observed, expected, contributions, chiSquare, df, done: true },
    };
}

/** The Mood median test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If all groups really share a median, then roughly the same share of each group should sit above the pooled median. Mood's test turns that idea into a table of above and below counts and asks how far the table is from the counts you would expect if group membership did not matter.",
        invariants: [
            "Every observation is counted exactly once, either above or at or below the median.",
            "Each cell's expected count preserves the observed row and column totals.",
            "Each term in the chi-square sum is nonnegative.",
        ],
        correctness:
            "Under the null hypothesis that all groups have the same median, the above and below indicators are exchangeable across groups, so the cell counts follow a hypergeometric-like distribution with the given margins. The Pearson statistic on this two-by-g table is asymptotically chi-square with (g - 1) degrees of freedom, which justifies comparing it to that reference distribution. Ties at the median are placed in the lower column consistently, which keeps the margins exact.",
        complexityRationale:
            "Finding the pooled median sorts N values in O(N log N). Counting and filling the table is linear in N and g, and the table itself is O(g).",
        uses: [
            "Comparing medians across treatments when distributions are skewed",
            "Robust alternative to one-way analysis of variance",
            "Quick screening before a more detailed nonparametric test",
        ],
        references: [
            "Mood, On the Asymptotic Efficiency of Certain Nonparametric Tests, 1950",
            "Siegel and Castellan, Nonparametric Statistics, Chapter 7",
        ],
        workedExample:
            "For groups (1, 2, 3, 4, 5), (3, 4, 5, 6, 7), and (2, 3, 3, 4) the pooled median is 3.5. Above it lie 2, 4, and 1 values, and at or below lie 3, 1, and 3, so the table is [[2, 3], [4, 1], [1, 3]] and the chi-square statistic is about 3.2 with two degrees of freedom.",
    },
    id: "mood-median-test",
    name: "Mood's Median Test",
    category: "statistics-probability",
    complexity: { time: "O(N log N)", space: "O(N + g)" },
    defaultInput: {
        groups: [
            [1, 2, 3, 4, 5],
            [3, 4, 5, 6, 7],
            [2, 3, 3, 4],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "pool all observations and find the grand median",
        "count each group's observations above and at or below the median",
        "fill the contingency table with those counts",
        "compute the expected count for every cell from the row and column totals",
        "accumulate (observed - expected)^2 / expected over the cells",
        "set degrees of freedom to (rows - 1) times (columns - 1)",
        "done: report the chi-square statistic and degrees of freedom",
    ],
};

export default module;
