/**
 * runs-test.ts - Wald-Wolfowitz Runs Test
 *
 * Given a sequence of two symbols, a run is a maximal block of equal symbols.
 * Too few runs suggests clustering and too many suggests alternation, so the
 * observed run count is standardized against its mean and variance under the
 * null hypothesis that the symbols are in random order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Standard normal cumulative distribution using the Abramowitz-Stegun erf approximation. */
export function normalCdf(z: number): number {
    const sign = z < 0 ? -1 : 1;
    const x = Math.abs(z) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * x);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    const erf = sign * (1 - poly * Math.exp(-x * x));
    return 0.5 * (1 + erf);
}

export interface RunsStatistics {
    n1: number;
    n2: number;
    runs: number;
    expected: number;
    variance: number;
    z: number;
    pValue: number;
}

/** Count runs and compute the normal approximation for the runs test. */
export function runsStatistics(sequence: number[]): RunsStatistics {
    const n1 = sequence.filter((value) => value === 1).length;
    const n2 = sequence.length - n1;
    let runs = sequence.length > 0 ? 1 : 0;
    for (let i = 1; i < sequence.length; i += 1) {
        if (sequence[i] !== sequence[i - 1]) {
            runs += 1;
        }
    }
    const n = sequence.length;
    const expected = n > 0 ? (2 * n1 * n2) / n + 1 : 0;
    const variance =
        n > 1 ? (2 * n1 * n2 * (2 * n1 * n2 - n)) / (n * n * (n - 1)) : 0;
    const z = variance > 0 ? (runs - expected) / Math.sqrt(variance) : 0;
    const pValue = variance > 0 ? 2 * (1 - normalCdf(Math.abs(z))) : 1;
    return { n1, n2, runs, expected, variance, z, pValue };
}

function makeCells(
    sequence: number[],
    active: number,
    runOf: number[],
): VisualEntity[] {
    return sequence.map((value, index) => {
        const state: EntityState =
            index === active ? "comparing" : index < active ? "visited" : "idle";
        return {
            id: `symbol-${index}`,
            type: "character",
            label: `${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, run: runOf[index] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequence?: number[] } | null) ?? {};
    const sequence =
        Array.isArray(task.sequence) && task.sequence.length > 0
            ? task.sequence.map((value) => (value === 1 ? 1 : 0))
            : [1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0];
    const stats = runsStatistics(sequence);
    const runOf: number[] = [];
    let runIndex = 0;
    sequence.forEach((value, index) => {
        if (index > 0 && value !== sequence[index - 1]) {
            runIndex += 1;
        }
        runOf.push(runIndex);
    });
    const metaBase = { sequence, ...stats };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description: `Sequence of ${sequence.length} symbols: ${stats.n1} ones and ${stats.n2} zeros.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { ...metaBase },
    };
    step += 1;

    let partialRuns = 1;
    for (let i = 0; i < sequence.length; i += 1) {
        if (i > 0 && sequence[i] !== sequence[i - 1]) {
            partialRuns += 1;
        }
        yield {
            stepNumber: step,
            entities: makeCells(sequence, i, runOf),
            edges: [],
            description: `Scan position ${i}: symbol ${sequence[i]}, ${partialRuns} run${partialRuns === 1 ? "" : "s"} so far.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { ...metaBase, index: i, partialRuns },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description: `Observed ${stats.runs} runs; expected runs are 2 n1 n2 / n + 1 = ${stats.expected.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "text",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description: `Variance under randomness is ${stats.variance.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description: `Standardized score z = (${stats.runs} - ${stats.expected.toFixed(3)}) / sqrt(${stats.variance.toFixed(3)}) = ${stats.z.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description: `Two-sided p-value from the normal approximation: ${stats.pValue.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(sequence, -1, runOf),
        edges: [],
        description:
            stats.pValue < 0.05
                ? "Done: the small p-value rejects the hypothesis of random order."
                : "Done: the large p-value is consistent with random order.",
        codeLineNumber: 6,
        layout: "text",
        meta: { ...metaBase, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a sequence of two symbols is in random order, the number of alternations between them is predictable. Clumping produces few runs and strict alternation produces many. The runs test compares the observed run count to its null expectation, scaled by its standard deviation, which turns the count into a familiar z score.",
        invariants: [
            "n1 plus n2 equals the sequence length.",
            "One run is counted at the start and one more for every change of symbol.",
            "The expected run count is symmetric in n1 and n2.",
        ],
        correctness:
            "Under the null hypothesis of random order the run count has mean 2 n1 n2 / n + 1 and the stated variance, both classical exact results from combinatorics. The standardized statistic is asymptotically standard normal by the central limit theorem, so the two-sided p-value 2 (1 - Phi(|z|)) is a valid large-sample approximation. The code computes each quantity directly from its definition.",
        complexityRationale:
            "A single pass counts the two symbols and the runs, so time is O(n). The run labels and the sequence take O(n) space.",
        uses: [
            "Testing whether residuals or a sequence are random",
            "Quality control checks for trends and clustering",
            "Assessing the output of a random number generator",
        ],
        references: [
            "Wald and Wolfowitz, On a Test Whether Two Samples are from the Same Population, Annals of Mathematical Statistics, 1940",
            "Bradley, Distribution-Free Statistical Tests, Prentice-Hall, 1968",
        ],
        workedExample:
            "The sequence 1, 1, 0, 1, 0 has n1 = 3, n2 = 2, and 4 runs. The expected count is 2 * 3 * 2 / 5 + 1 = 3.4 and the variance is about 0.64, giving z about 0.75 and a two-sided p-value near 0.45, so randomness is not rejected.",
    },
    id: "runs-test",
    name: "Wald-Wolfowitz Runs Test",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sequence: [1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0] },
    visualType: "text",
    run,
    pseudocode: [
        "given a sequence of two symbols, count n1 of the first and n2 of the second",
        "count the number of runs R, the maximal blocks of equal symbols",
        "expected runs = 2 n1 n2 / (n1 + n2) + 1",
        "variance = 2 n1 n2 (2 n1 n2 - n1 - n2) / ((n1 + n2)^2 (n1 + n2 - 1))",
        "standardize z = (R - expected) / sqrt(variance)",
        "compute the two-sided p-value 2 (1 - Phi(|z|))",
        "done: a small p-value rejects the hypothesis of random order",
    ],
};

export default module;
