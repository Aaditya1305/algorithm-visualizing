/**
 * arithmetic-slices-count.ts - Counting Arithmetic Slices
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A slice is a contiguous subarray of length at least three whose consecutive
 * differences are all equal. The classic one-dimensional DP is
 *
 *   dp[i] = dp[i-1] + 1   when A[i]-A[i-1] = A[i-1]-A[i-2]
 *   dp[i] = 0            otherwise
 *
 * where dp[i] counts the arithmetic slices ending at index i. Summing dp gives
 * the total number of arithmetic slices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the array values.
 *   - Row 1 holds the dp values ending at each index.
 *   - The three compared positions are YELLOW (comparing) and the current dp
 *     result is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A run of length L of equal differences contributes L-2 slices ending at
 *     its last position, so dp grows by one inside a run.
 *   - The total is at least zero and at most O(n²).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a small matrix.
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
 * The arithmetic slice counter.
 *
 * @param input `{ array }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[] } | null) ?? {};
    const arr = task.array ?? [1, 2, 3, 4, 2];
    const n = arr.length;
    const dp = new Array<number>(n).fill(0);
    const display: number[][] = [[...arr], [...dp]];
    let total = 0;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map([
            ["1,0", "sorted"],
            ["1,1", "sorted"],
        ]),
        "Set up dp[0] = dp[1] = 0 and total = 0: no slice fits in fewer than three elements.",
        { total },
    );

    for (let i = 2; i < n; i += 1) {
        const d1 = (arr[i] ?? 0) - (arr[i - 1] ?? 0);
        const d2 = (arr[i - 1] ?? 0) - (arr[i - 2] ?? 0);
        yield frame(
            1,
            new Map([
                [`0,${i}`, "comparing"],
                [`0,${i - 1}`, "active"],
                [`0,${i - 2}`, "active"],
            ]),
            `Index ${i}: compare differences ${d1} and ${d2}.`,
            { i, d1, d2 },
        );

        if (d1 === d2) {
            dp[i] = (dp[i - 1] ?? 0) + 1;
            display[1]![i] = dp[i] ?? 0;
            yield frame(
                2,
                new Map([
                    [`0,${i}`, "comparing"],
                    [`1,${i}`, "sorted"],
                    [`1,${i - 1}`, "active"],
                ]),
                `Equal differences: dp[${i}] = dp[${i - 1}] + 1 = ${dp[i]} slices end here.`,
                { i, dp: dp[i] ?? 0 },
            );
        } else {
            dp[i] = 0;
            display[1]![i] = 0;
            yield frame(
                3,
                new Map([
                    [`0,${i}`, "comparing"],
                    [`1,${i}`, "highlight"],
                ]),
                "Differences differ: the arithmetic run restarts, so dp is 0.",
                { i, dp: 0 },
            );
        }

        total += dp[i] ?? 0;
        yield frame(4, new Map([[`1,${i}`, "sorted"]]), `total = ${total} after adding dp[${i}].`, {
            i,
            total,
        });
    }

    yield frame(
        5,
        new Map(Array.from({ length: n }, (_, i) => [`1,${i}`, "sorted"] as [string, EntityState])),
        `Done: ${total} arithmetic slices.`,
        { total, dp: [...dp] },
    );
}

/** The arithmetic slice module, registered with the engine. */
const module: AlgorithmModule = {
    id: "arithmetic-slices-count",
    name: "Arithmetic Slices",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { array: [1, 2, 3, 4, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0] <- dp[1] <- 0 and total <- 0",
        "for i <- 2 to n-1: compare A[i]-A[i-1] with A[i-1]-A[i-2]",
        "if equal: dp[i] <- dp[i-1] + 1, the new slice plus every earlier one extended",
        "else: dp[i] <- 0, the arithmetic run restarts",
        "total <- total + dp[i]",
        "done: total counts every contiguous arithmetic slice of length at least 3",
    ],
    education: {
        intuition:
            "A contiguous arithmetic slice is determined by its run of equal differences. Once a run has three elements, every longer prefix ending at the same index is also a slice, so the count ending at i is exactly one more than the count ending at i-1 while the differences keep matching.",
        invariants: [
            "dp[i] counts arithmetic slices that end exactly at index i.",
            "dp[i] is zero whenever the last two differences differ.",
            "total equals the sum of the dp values processed so far.",
        ],
        correctness:
            "Every arithmetic slice ending at i has length at least three, and removing its first element leaves an arithmetic slice ending at i-1 unless it had length exactly three. So the slices ending at i are the length-three slice plus the extensions of the slices ending at i-1, giving dp[i] = dp[i-1] + 1 inside a run. When the differences differ no slice of length three ends at i, so dp[i] = 0. Summing over i counts each slice once by its right endpoint.",
        complexityRationale:
            "One pass over the array does constant work per index, so time is O(n). The dp array uses O(n) space, which can be reduced to O(1) by keeping only the previous value.",
        uses: [
            "Detecting regular runs in time series",
            "Teaching a linear DP with a sliding local state",
            "Warm-up for counting subarrays with a structural property",
        ],
        references: [
            "LeetCode problem 413, Arithmetic Slices",
            "Cormen et al., Introduction to Algorithms, dynamic programming chapters",
        ],
        workedExample:
            "For [1,2,3,4,2] the first differences are 1,1,1,-2. dp becomes [0,0,1,2,0], and the total is 3: [1,2,3], [2,3,4], and [1,2,3,4].",
    },
};

export default module;
