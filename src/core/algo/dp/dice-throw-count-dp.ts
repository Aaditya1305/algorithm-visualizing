/**
 * dice-throw-count-dp.ts - Dice Throw Counting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Counts the ordered outcomes of rolling `rolls` dice, each with `faces` faces,
 * that sum to `target`:
 *
 *   dp[0][0] = 1
 *   dp[r][s] = sum over face f = 1..faces of dp[r-1][s-f]   when s >= f
 *
 * Dice are distinguishable and the order of rolls matters, so each face choice
 * is a separate branch of the recurrence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rolls · target · faces)
 *   Space: O(rolls · target)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row r of the grid is the table for r dice.
 *   - The cell being computed is YELLOW (comparing).
 *   - The previous-row cells it reads are PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The row sum for r dice is faces^r.
 *   - dp[r][s] is zero when s is below r or above r·faces.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a number matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" → state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * The dice throw counter.
 *
 * @param input `{ rolls, faces, target }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rolls?: number; faces?: number; target?: number } | null) ?? {};
    const rolls = Math.max(0, Math.min(6, Math.floor(task.rolls ?? 3)));
    const faces = Math.max(1, Math.min(8, Math.floor(task.faces ?? 6)));
    const target = Math.max(0, Math.min(30, Math.floor(task.target ?? 10)));
    const dp: number[][] = Array.from({ length: rolls + 1 }, () =>
        new Array<number>(target + 1).fill(0),
    );
    dp[0]![0] = 1;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(dp, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map([["0,0", "sorted"]]),
        `Set up dp[0][0] = 1: one empty roll sums to 0 (${rolls} dice, ${faces} faces).`,
        { rolls, faces, target },
    );

    for (let r = 1; r <= rolls; r += 1) {
        for (let s = 0; s <= target; s += 1) {
            yield frame(
                1,
                new Map([[`${r},${s}`, "comparing"]]),
                `Compute dp[${r}][${s}] for ${r} dice.`,
                { r, s },
            );

            yield frame(
                2,
                new Map([[`${r},${s}`, "active"]]),
                `Sum the previous row over every face from 1 to ${faces}.`,
                { r, s },
            );

            let total = 0;
            const states = new Map<string, EntityState>();
            for (let f = 1; f <= faces; f += 1) {
                if (s - f >= 0) {
                    total += dp[r - 1]?.[s - f] ?? 0;
                    states.set(`${r - 1},${s - f}`, "highlight");
                }
            }
            dp[r]![s] = total;
            states.set(`${r},${s}`, "comparing");
            yield frame(3, states, `dp[${r}][${s}] = ${total} ordered outcomes reach sum ${s}.`, {
                r,
                s,
                ways: total,
            });
        }
    }

    const answer = dp[rolls]?.[target] ?? 0;
    yield frame(
        4,
        new Map([[`${rolls},${target}`, "sorted"]]),
        `Answer: dp[${rolls}][${target}] = ${answer}.`,
        { ways: answer },
    );
    yield frame(
        5,
        new Map([[`${rolls},${target}`, "sorted"]]),
        `Done: ${answer} ways to roll a sum of ${target} with ${rolls} dice.`,
        { ways: answer, table: dp },
    );
}

/** The dice throw module, registered with the engine. */
const module: AlgorithmModule = {
    id: "dice-throw-count-dp",
    name: "Dice Throw Counting",
    category: "dynamic-programming",
    complexity: { time: "O(rolls·target·faces)", space: "O(rolls·target)" },
    defaultInput: { rolls: 3, faces: 6, target: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0][0] <- 1, all other sums unreachable",
        "for r <- 1 to rolls: for s <- 0 to target",
        "dp[r][s] <- sum over face <- 1..faces of dp[r-1][s-face] when s >= face",
        "each face is a separate branch because the order of rolls matters",
        "answer <- dp[rolls][target]",
        "done: count ordered dice sequences reaching the target",
    ],
    education: {
        intuition:
            "Think of building a roll one die at a time. If the first r-1 dice already sum to s-f, then the r-th die showing f finishes at s. Every face is a different outcome, so the counts add.",
        invariants: [
            "dp[r][s] counts ordered sequences of exactly r dice summing to s.",
            "Row 0 has only dp[0][0] = 1.",
            "dp[r][s] is zero unless r <= s <= r·faces.",
        ],
        correctness:
            "Every sequence of r dice has a unique last face f and a prefix of r-1 dice summing to s-f, so the sequences are partitioned by f. Summing dp[r-1][s-f] over faces counts each sequence exactly once. Induction from dp[0][0]=1 gives the result.",
        complexityRationale:
            "There are rolls·target cells and each tries up to faces faces, so time is O(rolls·target·faces). The table holds O(rolls·target) entries, and only the previous row is needed for O(target) space.",
        uses: [
            "Probability distributions of dice and board games",
            "Counting bounded compositions of an integer",
            "Teaching 2D counting DP",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, dynamic programming",
            "Feller, An Introduction to Probability Theory and Its Applications, Volume 1",
        ],
        workedExample:
            "With 2 six-sided dice there are 36 outcomes; sums 2 through 12 appear 1,2,3,4,5,6,5,4,3,2,1 times. For 3 dice and target 10 the table gives 27 ways.",
    },
};

export default module;
