/**
 * bitonic-tsp.ts – Bitonic TSP
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For points sorted by x, a bitonic tour starts at the leftmost point, moves
 * strictly right to the rightmost point, then moves strictly left back to the
 * start, visiting every point exactly once. It is the union of two increasing
 * paths that share both endpoints. The DP state is the pair of current
 * endpoints:
 *
 *   dp[i][j] = shortest pair of paths covering points 0..j with endpoints i and j
 *
 * with i < j. Extending the longer path gives dp[i][j] from dp[i][j-1], while
 * closing the shorter path gives the other half of the recurrence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are drawn at their coordinates (layout "point").
 *   - The edge just extended is YELLOW (comparing).
 *   - The best closing edge is GREEN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 3],
    [2, 1],
    [3, 4],
    [4, 2],
    [5, 0],
];

function distance(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function pointNodes(points: Pt[], states: Map<number, EntityState>): VisualEntity[] {
    return points.map((point, index) => ({
        id: `p-${index}`,
        type: "node",
        label: String(index),
        value: [point[0], point[1]],
        state: states.get(index) ?? "unvisited",
        x: point[0] * 50,
        y: -point[1] * 50,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function edge(i: number, j: number, state: EntityState): VisualEdge {
    return {
        id: `e-${Math.min(i, j)}-${Math.max(i, j)}`,
        sourceId: `p-${i}`,
        targetId: `p-${j}`,
        label: "",
        state,
        directed: false,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const sorted = [...(task.points ?? DEFAULT_POINTS)].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const n = sorted.length;
    let step = 0;

    if (n <= 1) {
        yield {
            stepNumber: step,
            entities: pointNodes(sorted, new Map()),
            edges: [],
            description: "Fewer than two points: the tour has length 0.",
            codeLineNumber: 0,
            layout: "point",
            meta: { answer: 0 },
        };
        return;
    }

    yield {
        stepNumber: step,
        entities: pointNodes(sorted, new Map()),
        edges: [],
        description: "Sort points by x so both tour paths move rightward.",
        codeLineNumber: 0,
        layout: "point",
        meta: { count: n },
    };
    step += 1;

    const dp: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(Number.POSITIVE_INFINITY));
    dp[0]![1] = distance(sorted[0] ?? [0, 0], sorted[1] ?? [0, 0]);

    yield {
        stepNumber: step,
        entities: pointNodes(sorted, new Map<number, EntityState>([[0, "active"], [1, "active"]])),
        edges: [edge(0, 1, "path")],
        description: `Base case: dp[0][1] = distance(0, 1) = ${dp[0]?.[1]?.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { i: 0, j: 1, value: dp[0]?.[1] ?? 0 },
    };
    step += 1;

    for (let j = 2; j < n; j += 1) {
        yield {
            stepNumber: step,
            entities: pointNodes(sorted, new Map<number, EntityState>([[j, "active"]])),
            edges: [],
            description: `Process point ${j}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { j },
        };
        step += 1;

        for (let i = 0; i < j - 1; i += 1) {
            dp[i]![j] = (dp[i]?.[j - 1] ?? 0) + distance(sorted[j - 1] ?? [0, 0], sorted[j] ?? [0, 0]);
            yield {
                stepNumber: step,
                entities: pointNodes(
                    sorted,
                    new Map<number, EntityState>([[i, "comparing"], [j - 1, "comparing"], [j, "comparing"]]),
                ),
                edges: [edge(j - 1, j, "comparing")],
                description: `Extend the longer path: dp[${i}][${j}] = ${dp[i]?.[j]?.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { i, j, value: dp[i]?.[j] ?? 0 },
            };
            step += 1;
        }

        let best = Number.POSITIVE_INFINITY;
        let bestK = 0;
        for (let k = 0; k < j - 1; k += 1) {
            const candidate = (dp[k]?.[j - 1] ?? 0) + distance(sorted[k] ?? [0, 0], sorted[j] ?? [0, 0]);
            if (candidate < best) {
                best = candidate;
                bestK = k;
            }
        }
        dp[j - 1]![j] = best;
        yield {
            stepNumber: step,
            entities: pointNodes(
                sorted,
                new Map<number, EntityState>([[bestK, "comparing"], [j - 1, "active"], [j, "active"]]),
            ),
            edges: [edge(bestK, j, "comparing")],
            description: `Close the shorter path from ${bestK}: dp[${j - 1}][${j}] = ${best.toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { i: j - 1, j, k: bestK, value: best },
        };
        step += 1;
    }

    let answer = Number.POSITIVE_INFINITY;
    let bestI = 0;
    for (let i = 0; i < n - 1; i += 1) {
        const candidate = (dp[i]?.[n - 1] ?? 0) + distance(sorted[i] ?? [0, 0], sorted[n - 1] ?? [0, 0]);
        if (candidate < answer) {
            answer = candidate;
            bestI = i;
        }
    }

    yield {
        stepNumber: step,
        entities: pointNodes(sorted, new Map<number, EntityState>([[bestI, "comparing"], [n - 1, "comparing"]])),
        edges: [edge(bestI, n - 1, "path")],
        description: `Close the tour from ${bestI}: answer = ${answer.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { answer, i: bestI },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            sorted,
            new Map<number, EntityState>(sorted.map((_, index) => [index, "sorted"] as [number, EntityState])),
        ),
        edges: [edge(0, 1, "path"), edge(bestI, n - 1, "path")],
        description: `Bitonic tour length = ${answer.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { answer },
    };
}

const module: AlgorithmModule = {
    id: "bitonic-tsp",
    name: "Bitonic TSP",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "sort points by x coordinate",
        "set dp[0][1] <- distance(0, 1)",
        "for j from 2 to n-1:",
        "  for i from 0 to j-2: dp[i][j] <- dp[i][j-1] + distance(j-1, j)",
        "  dp[j-1][j] <- min over k < j-1 of dp[k][j-1] + distance(k, j)",
        "answer <- min over i of dp[i][n-1] + distance(i, n-1)",
        "done: answer is the bitonic tour length",
    ],
    education: {
        intuition:
            "A bitonic tour is two rightward paths from the leftmost point to the rightmost one. Sorting by x lets the DP grow the visited prefix while remembering only where the two paths currently end. Adding the next point extends whichever path is longer, or closes the shorter one onto the new point.",
        invariants: [
            "dp[i][j] covers exactly points 0..j with path endpoints i and j, where i < j.",
            "All points below j are visited by one of the two paths.",
            "The two paths never cross because both are monotone in x.",
        ],
        correctness:
            "In any optimal pair of paths covering 0..j, the new point j is the end of one path and the other ends at some i < j. If i < j-1, then point j-1 had to be on the path ending at j, giving the extension case. If i = j-1, the other path ended at some k and jumps to j, giving the closing case. Both are tried, so induction yields the optimum, and the final closing edge completes the tour.",
        complexityRationale:
            "The table has O(n^2) upper-triangular entries and each is filled in constant time, so time is O(n^2). The full table costs O(n^2) space, though only the previous column is needed for the value itself.",
        uses: [
            "Planning a back-and-forth sweep over ordered points",
            "Routing a single vehicle that must return along a line",
            "Teaching the two-endpoint DP state",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Problem 15-3",
            "Jünger, Reinelt, and Rinaldi, The Traveling Salesman Problem, 1995",
        ],
        workedExample:
            "For points (0,0), (1,3), (2,1), (3,4), (4,2), (5,0), the DP pairs the two paths so each covers a zigzag, and the best closing edge joins the last unpaired endpoint to (5,0).",
    },
};

export default module;
