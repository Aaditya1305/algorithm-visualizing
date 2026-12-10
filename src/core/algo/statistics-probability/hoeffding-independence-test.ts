/**
 * hoeffding-independence-test.ts - Hoeffding's D Test of Independence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hoeffding's D compares the joint distribution of two variables with the
 * product of their marginals using ranks. For every point it counts how many
 * points lie below it in both ranks, then combines three sums into a single
 * statistic. Under independence D is close to zero, while strong dependence
 * pushes it positive. The implementation uses a Fenwick tree so the bivariate
 * rank counts cost O(n log n) instead of O(n^2).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each observed pair is a node at its original coordinates.
 *   - The current point is the pivot and points below it in both ranks are
 *     marked visited, drawing the lower-left quadrant that defines Q_i.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface HoeffdingInput {
    pairs?: Point[];
}

/** Average ranks, so tied values share the midpoint of their positions. */
function averageRanks(values: number[]): number[] {
    const n = values.length;
    const order = values
        .map((value, index) => ({ value, index }))
        .sort((a, b) => (a.value !== b.value ? a.value - b.value : a.index - b.index));
    const result = new Array<number>(n).fill(0);
    let i = 0;
    while (i < n) {
        let j = i;
        while (j + 1 < n && order[j + 1]!.value === order[i]!.value) {
            j += 1;
        }
        const rank = (i + j) / 2 + 1;
        for (let k = i; k <= j; k += 1) {
            result[order[k]!.index] = rank;
        }
        i = j + 1;
    }
    return result;
}

class Fenwick {
    private readonly tree: number[];
    constructor(size: number) {
        this.tree = new Array<number>(size + 1).fill(0);
    }
    add(index: number, delta: number): void {
        for (let i = index; i < this.tree.length; i += i & -i) {
            this.tree[i] = (this.tree[i] ?? 0) + delta;
        }
    }
    prefix(index: number): number {
        let sum = 0;
        for (let i = index; i > 0; i -= i & -i) {
            sum += this.tree[i] ?? 0;
        }
        return sum;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HoeffdingInput | null) ?? {};
    const rawPairs = Array.isArray(task.pairs) ? task.pairs : [
        [1, 2],
        [2, 1],
        [3, 5],
        [4, 3],
        [5, 8],
        [6, 6],
        [7, 9],
        [8, 4],
        [9, 10],
        [10, 7],
    ];
    const pairs: Point[] = rawPairs.map((value) => {
        const x = Number(Array.isArray(value) ? value[0] : 0);
        const y = Number(Array.isArray(value) ? value[1] : 0);
        return [Number.isFinite(x) ? x : 0, Number.isFinite(y) ? y : 0];
    });
    const n = pairs.length;
    const rankX = averageRanks(pairs.map((point) => point[0]));
    const rankY = averageRanks(pairs.map((point) => point[1]));
    const uniqueY = [...new Set(rankY)].sort((a, b) => a - b);
    const yIndex = new Map<number, number>(uniqueY.map((value, index) => [value, index]));

    const qValues = new Array<number>(n).fill(0);
    const order = pairs.map((_point, index) => index).sort((a, b) => (rankX[a]! - rankX[b]! !== 0 ? rankX[a]! - rankX[b]! : a - b));
    const fenwick = new Fenwick(uniqueY.length);
    let cursor = 0;
    while (cursor < n) {
        let end = cursor;
        while (end + 1 < n && rankX[order[end + 1]!] === rankX[order[cursor]!]) {
            end += 1;
        }
        for (let k = cursor; k <= end; k += 1) {
            const index = order[k]!;
            qValues[index] = 1 + fenwick.prefix(yIndex.get(rankY[index]!) ?? 0);
        }
        for (let k = cursor; k <= end; k += 1) {
            fenwick.add((yIndex.get(rankY[order[k]!]!) ?? 0) + 1, 1);
        }
        cursor = end + 1;
    }

    let d1 = 0;
    let d2 = 0;
    let d3 = 0;
    let step = 0;

    const makeEntities = (current: number): VisualEntity[] =>
        pairs.map((point, index) => {
            let state: EntityState = "unvisited";
            if (index === current) {
                state = "comparing";
            } else if (
                current >= 0 &&
                rankX[index]! < rankX[current]! &&
                rankY[index]! < rankY[current]!
            ) {
                state = "visited";
            }
            return {
                id: `pair-${index}`,
                type: "node",
                label: `${index}`,
                value: [point[0], point[1]],
                state,
                x: point[0],
                y: point[1],
                width: 0,
                height: 0,
                metadata: {
                    index,
                    rankX: rankX[index] ?? 0,
                    rankY: rankY[index] ?? 0,
                    q: qValues[index] ?? 0,
                    quadrant: current >= 0 && index !== current && rankX[index]! < rankX[current]! && rankY[index]! < rankY[current]!,
                },
            };
        });

    const statistic = (): number => {
        if (n < 5) {
            return 0;
        }
        const numerator = (n - 2) * (n - 3) * d1 + d2 - 2 * (n - 2) * d3;
        const denominator = n * (n - 1) * (n - 2) * (n - 3) * (n - 4);
        return denominator !== 0 ? (30 * numerator) / denominator : 0;
    };

    const emit = (line: number, description: string, current: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(current),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                n,
                ranksX: [...rankX],
                ranksY: [...rankY],
                qValues: [...qValues],
                d1,
                d2,
                d3,
                D: statistic(),
                current,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Ranked ${n} paired observations; Hoeffding's D needs at least five points.`, -1);
    yield emit(1, "Initialized the three sums D1, D2 and D3 to zero.", -1);

    for (let index = 0; index < n; index += 1) {
        const r = rankX[index]!;
        const s = rankY[index]!;
        const q = qValues[index]!;
        yield emit(2, `Point ${index} has ranks (${r}, ${s}) and Q = ${q}, counting points below it in both ranks.`, index);
        d1 += (q - 1) * (q - 2);
        d2 += (r - 1) * (r - 2) * (s - 1) * (s - 2);
        d3 += (r - 2) * (s - 2) * (q - 1);
        yield emit(3, `Accumulated D1 = ${d1.toFixed(3)}, D2 = ${d2.toFixed(3)}, D3 = ${d3.toFixed(3)}.`, index);
    }

    yield emit(4, `Combined the sums into D = ${statistic().toFixed(6)}.`, -1);
    yield emit(5, `Done: D = ${statistic().toFixed(6)}; larger values indicate stronger dependence.`, -1);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If two variables are independent, knowing one tells you nothing about the other, so the points fill the plane without a pattern. Hoeffding's D checks this by comparing, for every point, how many points fall in its lower-left quadrant against what the separate ranks would predict. A consistent excess or deficit across points signals dependence.",
        invariants: [
            "Ranks are a permutation of the average positions, so ties share their midpoint rank.",
            "Q_i is one plus the number of points with both ranks strictly smaller than point i.",
            "The statistic depends only on the ranks, so any strictly increasing transform of x or y leaves D unchanged.",
        ],
        correctness:
            "The three sums are exactly the finite-sample expansion of the integrated squared difference between the joint cumulative distribution and the product of the marginals, expressed through bivariate ranks. The Fenwick tree computes each Q_i by counting inserted points with smaller y rank while processing x ranks in increasing order, which is the same count as a double loop over all pairs. The final factor is the standard unbiased normalization, so D estimates a nonnegative population functional that is zero exactly under independence.",
        complexityRationale:
            "Ranking costs O(n log n). Each point is inserted once and queried once in the Fenwick tree, each operation O(log n), so the bivariate rank counts cost O(n log n) time. The tree and the rank arrays are O(n) space.",
        uses: [
            "Detecting nonlinear dependence before modeling",
            "Feature screening in high-dimensional data",
            "A rank-based alternative when Pearson correlation misses a pattern",
        ],
        references: [
            "Hoeffding, A Non-Parametric Test of Independence, Annals of Mathematical Statistics, 1948",
            "Hollander and Wolfe, Nonparametric Statistical Methods, 1999",
        ],
        workedExample:
            "For the points (1, 2), (2, 1), (3, 5) and (4, 3), ranks are (1, 2), (2, 1), (3, 4) and (4, 3). Point three has Q = 1 because no earlier point is below it in both ranks, while point four has Q = 2 because point three is below it in both. These counts feed the three sums.",
    },
    id: "hoeffding-independence-test",
    name: "Hoeffding's D Independence Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        pairs: [
            [1, 2],
            [2, 1],
            [3, 5],
            [4, 3],
            [5, 8],
            [6, 6],
            [7, 9],
            [8, 4],
            [9, 10],
            [10, 7],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "rank the x and y values",
        "initialize D1, D2 and D3 to zero",
        "for each point i, count Q_i as one plus points below it in both ranks",
        "accumulate D1, D2 and D3 from Q_i and the ranks",
        "combine the sums into D with the finite-sample factor",
        "done: report D",
    ],
};

export default module;
