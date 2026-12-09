/**
 * horvitz-thompson-estimator.ts - Horvitz-Thompson Estimator of a Total
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When units are sampled with unequal probabilities, a plain sum of the
 * sampled values is biased toward the units that happen to be easy to catch.
 * The Horvitz-Thompson estimator divides each observed value by its inclusion
 * probability pi and sums the weighted contributions:
 *
 *     total = sum over sampled i of y[i] / pi[i]
 *
 * Each unit is counted, on average, once: it appears with probability pi and
 * is inflated by 1/pi, so its expected contribution is exactly y[i]. The
 * estimator is therefore design-unbiased for the population total without any
 * model assumption. The companion Hajek ratio divides by the sum of the
 * inverse probabilities.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n units
 *   Space: O(n) for the contribution bars (accumulators are constant)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A bar per unit whose height is its weighted contribution y[i] / pi[i].
 *   - The current unit is yellow, finished units green.
 *   - The final frame reports the total, the naive sum, and the ratio estimate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Sample {
    value: number;
    inclusion: number;
    contribution: number;
}

/** Build the contribution bars, highlighting the unit being processed. */
function makeBars(samples: Sample[], active: number, done: boolean): VisualEntity[] {
    return samples.map((sample, index) => {
        let state: EntityState = "idle";
        if (done || index < active) state = "sorted";
        else if (index === active) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `w${index + 1}=${sample.contribution.toFixed(2)}`,
            value: sample.contribution,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value: sample.value, inclusion: sample.inclusion },
        };
    });
}

/** The Horvitz-Thompson generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; inclusion?: number[] } | null) ?? {};
    const values = Array.isArray(task.values)
        ? task.values.filter((v): v is number => Number.isFinite(v))
        : [];
    const inclusion = Array.isArray(task.inclusion) ? task.inclusion : [];
    const n = Math.min(values.length, inclusion.length);
    const useDefault = n < 1;
    const baseValues = useDefault ? [10, 20, 30, 40, 50, 60] : values.slice(0, n);
    const baseInclusion = useDefault ? [0.2, 0.4, 0.5, 0.5, 0.8, 1] : inclusion.slice(0, n);

    const samples: Sample[] = baseValues.map((value, i) => {
        const pi = baseInclusion[i] as number;
        return { value, inclusion: pi, contribution: pi > 0 ? value / pi : 0 };
    });
    const inverseSum = samples.reduce((acc, s) => acc + (s.inclusion > 0 ? 1 / s.inclusion : 0), 0);
    const naiveSum = samples.reduce((acc, s) => acc + s.value, 0);

    let total = 0;
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(samples, -1, false),
        edges: [],
        description: `Horvitz-Thompson estimation over ${samples.length} units with unequal inclusion probabilities.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n: samples.length, total: 0, naiveSum, ratioEstimate: 0 },
    };
    step += 1;

    for (let i = 0; i < samples.length; i += 1) {
        const sample = samples[i] as Sample;
        yield {
            stepNumber: step,
            entities: makeBars(samples, i, false),
            edges: [],
            description: `Unit ${i + 1}: value ${sample.value} with inclusion ${sample.inclusion} gives weight ${sample.contribution.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n: samples.length, index: i, total, naiveSum, ratioEstimate: inverseSum > 0 ? total / inverseSum : 0 },
        };
        step += 1;

        total += sample.contribution;
        yield {
            stepNumber: step,
            entities: makeBars(samples, i, false),
            edges: [],
            description: `Running total ${total.toFixed(3)} after ${i + 1} units.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n: samples.length, index: i, total, naiveSum, ratioEstimate: inverseSum > 0 ? total / inverseSum : 0 },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(samples, samples.length, true),
        edges: [],
        description: `Estimate ${total.toFixed(3)} from ${samples.length} units; it is unbiased because every inclusion probability is positive.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n: samples.length, total, naiveSum, ratioEstimate: inverseSum > 0 ? total / inverseSum : 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(samples, samples.length, true),
        edges: [],
        description: `Done: Horvitz-Thompson total ${total.toFixed(3)}, naive sum ${naiveSum.toFixed(3)}, ratio estimate ${(inverseSum > 0 ? total / inverseSum : 0).toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n: samples.length, total, naiveSum, ratioEstimate: inverseSum > 0 ? total / inverseSum : 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Unequal sampling makes some units much likelier to appear than others. If you simply add up what you saw, over-represented units dominate. The Horvitz-Thompson fix inflates each observed unit by the reciprocal of the chance it had to be seen, so a unit caught with probability one fifth counts five times. On average every unit then contributes exactly its true value, no matter how skewed the sampling was.",
        invariants: [
            "Each unit's expected contribution is its true value because it appears with probability pi and is divided by pi.",
            "When every inclusion probability is one, the estimator equals the ordinary total.",
            "With a common inclusion probability p, the estimator equals the ordinary sum divided by p.",
        ],
        correctness:
            "The expectation over the sampling design is the sum over units of pi[i] times y[i]/pi[i], which is the population total. This holds by linearity of expectation and needs no independence between units, only that each pi is positive. The Hajek ratio divides by the estimated population size, sum of 1/pi, which trades a little bias for lower variance when the total is not the only target.",
        complexityRationale:
            "The estimator touches each unit a constant number of times, so it is linear in the sample size. The running total and inverse-probability sum are constant memory; only the displayed bars scale with n.",
        uses: [
            "Estimating population totals from complex survey designs",
            "Importance-weighted estimates in off-policy reinforcement learning",
            "Reweighting biased samples in observational studies",
        ],
        references: [
            "D. G. Horvitz and D. J. Thompson, A Generalization of Sampling Without Replacement from a Finite Universe, JASA, 1952",
            "C. M. Särndal, B. Swensson, and J. Wretman, Model Assisted Survey Sampling, 1992",
        ],
        workedExample:
            "Two units have values 10 and 20 with inclusion probabilities 0.2 and 0.4. Their weighted contributions are 50 and 50, so the estimated total is 100, while the naive sum of 30 badly underestimates it.",
    },
    id: "horvitz-thompson-estimator",
    name: "Horvitz-Thompson Estimator",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        values: [10, 20, 30, 40, 50, 60],
        inclusion: [0.2, 0.4, 0.5, 0.5, 0.8, 1],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the values y and the inclusion probabilities pi",
        "for each unit compute the weighted contribution y[i] / pi[i]",
        "add the contribution to the running total estimate",
        "the estimator is unbiased whenever every inclusion probability is positive",
        "done: report the Horvitz-Thompson total",
    ],
};

export default module;
