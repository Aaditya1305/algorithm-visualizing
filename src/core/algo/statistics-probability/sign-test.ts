/**
 * sign-test.ts - Exact Sign Test for Paired Samples
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The sign test compares two paired measurements without assuming a
 * distribution. For each pair it records whether the second value is larger,
 * smaller, or equal to the first, discards the ties, and asks whether the
 * remaining signs are balanced. Under the null hypothesis each sign is equally
 * likely, so the count of positive signs follows a binomial distribution with
 * p = one half, and an exact two-sided tail gives the p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n pairs
 *   Space: O(1) beyond the displayed frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per pair shows the signed difference after minus before.
 *   - Positive differences are swapped, negative ones comparing, ties idle.
 *   - meta carries the running counts, the statistic, and the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pair = [number, number];

const DEFAULT_PAIRS: Pair[] = [
    [10, 12],
    [8, 9],
    [15, 13],
    [7, 10],
    [9, 9],
    [12, 13],
    [14, 11],
    [6, 8],
];

/** Binomial coefficient for small n. */
function choose(n: number, k: number): number {
    if (k < 0 || k > n) {
        return 0;
    }
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return result;
}

/** Exact binomial CDF for p = one half. */
function binomialCdf(n: number, k: number): number {
    let total = 0;
    for (let i = 0; i <= Math.min(k, n); i += 1) {
        total += choose(n, i);
    }
    return total / Math.pow(2, n);
}

/** Build difference bars with the current pair highlighted. */
function makeBars(differences: number[], active: number): VisualEntity[] {
    return differences.map((difference, index) => {
        let state: EntityState = "idle";
        if (index === active) {
            state = "comparing";
        } else if (difference > 0) {
            state = "swapped";
        } else if (difference < 0) {
            state = "error";
        }
        return {
            id: `diff-${index}`,
            type: "bar" as const,
            label: `${difference > 0 ? "+" : ""}${difference}`,
            value: Math.abs(difference),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, difference },
        };
    });
}

/** The sign test generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { pairs?: Pair[] } | null) ?? {};
    const pairs =
        Array.isArray(task.pairs) && task.pairs.length > 0
            ? task.pairs.filter(
                  (pair): pair is Pair =>
                      Array.isArray(pair) && pair.length >= 2 && Number.isFinite(pair[0]) && Number.isFinite(pair[1]),
              )
            : DEFAULT_PAIRS;

    let positives = 0;
    let negatives = 0;
    let zeros = 0;
    const differences: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Sign test over ${pairs.length} paired observations with no counts yet.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { positives, negatives, zeros, n: 0, statistic: 0, pValue: 1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Scan each pair (before, after) and keep the sign of after minus before.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { positives, negatives, zeros, n: 0, statistic: 0, pValue: 1 },
    };
    step += 1;

    for (let index = 0; index < pairs.length; index += 1) {
        const pair = pairs[index] as Pair;
        const difference = (pair[1] ?? 0) - (pair[0] ?? 0);
        differences.push(difference);
        yield {
            stepNumber: step,
            entities: makeBars(differences, index),
            edges: [],
            description: `Pair ${index + 1}: ${pair[1]} minus ${pair[0]} equals ${difference}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { positives, negatives, zeros, n: positives + negatives, statistic: Math.min(positives, negatives), pValue: 1, difference },
        };
        step += 1;

        if (difference > 0) {
            positives += 1;
        } else if (difference < 0) {
            negatives += 1;
        } else {
            zeros += 1;
        }
        yield {
            stepNumber: step,
            entities: makeBars(differences, index),
            edges: [],
            description: `Running counts: ${positives} positive, ${negatives} negative, ${zeros} tied.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { positives, negatives, zeros, n: positives + negatives, statistic: Math.min(positives, negatives), pValue: 1 },
        };
        step += 1;
    }

    const n = positives + negatives;
    const statistic = Math.min(positives, negatives);
    yield {
        stepNumber: step,
        entities: makeBars(differences, -1),
        edges: [],
        description: `${n} nonzero differences remain after discarding ${zeros} ties.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { positives, negatives, zeros, n, statistic, pValue: 1 },
    };
    step += 1;

    const pValue = n === 0 ? 1 : Math.min(1, 2 * binomialCdf(n, statistic));
    yield {
        stepNumber: step,
        entities: makeBars(differences, -1),
        edges: [],
        description: `Two-sided tail: 2 times P(X <= ${statistic}) for X binomial(${n}, 0.5) equals ${pValue.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { positives, negatives, zeros, n, statistic, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(differences, -1),
        edges: [],
        description: `Done: ${positives} positive and ${negatives} negative signs, statistic ${statistic}, p-value ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { positives, negatives, zeros, n, statistic, pValue, done: true },
    };
}

/** The sign test module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Pairs often carry more information than two independent samples, but their magnitudes can be noisy or heavy-tailed. The sign test throws away the magnitudes and keeps only which side of the pair was larger. If the treatment truly does nothing, the two directions should be equally common, so an unusually lopsided count is evidence against that null.",
        invariants: [
            "Every nonzero difference contributes to exactly one of the positive or negative counts.",
            "The number of nonzero differences n equals positives plus negatives.",
            "The test statistic is the smaller of the two counts.",
        ],
        correctness:
            "Under the null hypothesis the signs are independent fair coin flips, so the number of positive signs is binomial(n, 1/2). The two-sided p-value doubles the lower tail probability, capped at one, which is exactly the probability of a count at least as extreme as the observed one. Ties carry no directional information and are dropped, which keeps the test exact conditional on the observed tie pattern.",
        complexityRationale:
            "Each pair needs one subtraction and one counter update, so the pass is linear in the number of pairs. The binomial tail sums at most n terms, and only a handful of counters are stored, so the extra space is constant.",
        uses: [
            "Before-and-after studies with skewed or ordinal measurements",
            "A/B tests where only the direction of change is trusted",
            "Robust quick checks that need no distributional assumption",
        ],
        references: [
            "Arbuthnot, An Argument for Divine Providence, Philosophical Transactions of the Royal Society, 1710",
            "Dixon and Mood, The Statistical Sign Test, Journal of the American Statistical Association, 1946",
        ],
        workedExample:
            "With differences (+2, +1, -2, +3, 0, +1, -3, +2) there are five positive, two negative, and one tie. So n = 7 and the statistic is 2. The lower tail P(X <= 2) for binomial(7, 0.5) is 29/128, so the two-sided p-value is 58/128, about 0.453.",
    },
    id: "sign-test",
    name: "Sign Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { pairs: DEFAULT_PAIRS },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the positive, negative, and zero counts",
        "for each paired observation (before, after)",
        "compute the difference after minus before",
        "increment the count for its sign and ignore zeros",
        "let n be the number of nonzero differences",
        "compute the two-sided binomial tail with p = one half",
        "done: report the counts, the test statistic, and the p-value",
    ],
};

export default module;
