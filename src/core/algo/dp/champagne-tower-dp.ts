/**
 * champagne-tower-dp.ts - Champagne Tower
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Glasses are stacked in a triangle. A glass holds one unit; any excess spills
 * equally into the two glasses directly below it. With `dp[r][c]` the liquid
 * arriving at row r, column c:
 *
 *   dp[0][0] = poured
 *   overflow = max(0, dp[r][c] - 1)
 *   dp[r+1][c]   += overflow / 2
 *   dp[r+1][c+1] += overflow / 2
 *
 * The amount in a target glass is min(1, dp[queryRow][queryCol]).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(queryRow²)
 *   Space: O(queryRow²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each glass is a cell in a triangular grid.
 *   - The glass being processed is YELLOW (comparing).
 *   - The two receiving glasses are PINK (highlight).
 *   - The queried glass is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Total liquid is conserved: each glass keeps at most one unit and spills
 *     the rest in two equal halves.
 *   - The configuration is symmetric, so dp[r][c] equals dp[r][r-c].
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for the triangular array of glasses.
 *
 * @param dp Liquid amounts by row and column.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(dp: number[][], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    dp.forEach((row, r) => {
        row.forEach((amount, c) => {
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: amount.toFixed(3),
                value: amount,
                state: states.get(`${r},${c}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/**
 * The champagne tower generator.
 *
 * @param input `{ poured, queryRow, queryCol }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { poured?: number; queryRow?: number; queryCol?: number } | null) ?? {};
    const poured = typeof task.poured === "number" ? task.poured : 4;
    const queryRow = Math.max(0, Math.min(20, Math.floor(task.queryRow ?? 2)));
    const queryCol = Math.max(0, Math.min(queryRow, Math.floor(task.queryCol ?? 1)));

    const dp: number[][] = [];
    for (let r = 0; r <= queryRow; r += 1) dp.push(new Array<number>(r + 1).fill(0));
    dp[0]![0] = poured;
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });

    yield frame(0, `${poured} units poured into the top glass.`, new Map([["0,0", "comparing"]]), {
        poured,
    });

    for (let r = 0; r < queryRow; r += 1) {
        yield frame(1, `Processing row ${r}.`, new Map([[`${r},0`, "highlight"]]), { row: r });

        for (let c = 0; c <= r; c += 1) {
            yield frame(
                2,
                `Glass (${r}, ${c}) holds ${(dp[r]?.[c] ?? 0).toFixed(3)}.`,
                new Map([[`${r},${c}`, "comparing"]]),
            );

            const overflow = Math.max(0, (dp[r]?.[c] ?? 0) - 1);
            yield frame(
                3,
                `Overflow ${overflow.toFixed(3)} splits into two halves.`,
                new Map([[`${r},${c}`, "comparing"]]),
                { overflow },
            );

            if (overflow > 0) {
                dp[r + 1]![c] = (dp[r + 1]?.[c] ?? 0) + overflow / 2;
                yield frame(
                    4,
                    `Left child (${r + 1}, ${c}) receives ${(overflow / 2).toFixed(3)}.`,
                    new Map([
                        [`${r},${c}`, "comparing"],
                        [`${r + 1},${c}`, "highlight"],
                    ]),
                );

                dp[r + 1]![c + 1] = (dp[r + 1]?.[c + 1] ?? 0) + overflow / 2;
                yield frame(
                    5,
                    `Right child (${r + 1}, ${c + 1}) receives ${(overflow / 2).toFixed(3)}.`,
                    new Map([
                        [`${r},${c}`, "comparing"],
                        [`${r + 1},${c + 1}`, "highlight"],
                    ]),
                );
            } else {
                yield frame(
                    4,
                    `No overflow from (${r}, ${c}), so children are unchanged.`,
                    new Map([[`${r},${c}`, "comparing"]]),
                );
                yield frame(
                    5,
                    `Both children of (${r}, ${c}) stay as they are.`,
                    new Map([[`${r},${c}`, "comparing"]]),
                );
            }
        }
    }

    const answer = Math.min(1, dp[queryRow]?.[queryCol] ?? 0);
    yield frame(
        6,
        `Glass (${queryRow}, ${queryCol}) contains ${answer.toFixed(3)} units.`,
        new Map([[`${queryRow},${queryCol}`, "sorted"]]),
        { answer },
    );
}

/** The champagne tower module, registered with the engine. */
const module: AlgorithmModule = {
    id: "champagne-tower-dp",
    name: "Champagne Tower",
    category: "dynamic-programming",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: { poured: 4, queryRow: 2, queryCol: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "dp[0][0] <- poured and all other glasses 0",
        "for row r from 0 to queryRow-1",
        "  for glass c from 0 to r",
        "    overflow <- max(0, dp[r][c] - 1)",
        "    dp[r+1][c] <- dp[r+1][c] + overflow / 2",
        "    dp[r+1][c+1] <- dp[r+1][c+1] + overflow / 2",
        "answer <- min(1, dp[queryRow][queryCol])",
    ],
    education: {
        intuition:
            "Physics is local: each glass keeps one unit and gives half of the rest to each child. Processing rows top to bottom means every glass already knows all the liquid it will receive before it spills. The target glass then simply holds its accumulated amount capped at one.",
        invariants: [
            "After processing row r, every glass above r has finished spilling.",
            "dp[r][c] is the total liquid that reached (r, c), possibly more than one unit.",
            "Overflow is never negative because a glass cannot spill liquid it does not have.",
        ],
        correctness:
            "Induct on the row. The top glass starts with all poured liquid. Assume every glass in row r holds its correct total; then its overflow is exactly the excess above one unit, and splitting it equally into the two children matches the physical rule. Row r+1 therefore accumulates the correct contributions from both parents. The queried glass is full exactly when its total is at least one, hence the cap.",
        complexityRationale:
            "There are 1 + 2 + ... + queryRow glasses processed, so O(queryRow²) time. The triangular table uses the same number of entries, O(queryRow²) space.",
        uses: [
            "Teaching grid DP with a physical story",
            "Modeling cascading distribution over layers",
            "Warm-up for probability flow on a lattice",
        ],
        references: [
            "LeetCode 799, Champagne Tower",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "Pour 4 units into the top glass with query (2, 1). Row 0 holds 4, so it spills 3: row 1 gets 1.5 and 1.5. Each row-1 glass spills 0.5, giving row 2 the amounts 0.25, 0.5, 0.25. The answer at (2, 1) is 0.5.",
    },
};

export default module;
