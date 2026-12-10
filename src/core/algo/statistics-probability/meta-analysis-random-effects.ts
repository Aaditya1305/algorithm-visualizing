/**
 * meta-analysis-random-effects.ts - DerSimonian-Laird Random-Effects Meta-Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Meta-analysis pools effect estimates from several studies, each with its own
 * variance. A fixed-effect pool trusts each study by its inverse variance, but
 * it assumes every study estimates the same true effect. The DerSimonian-Laird
 * random-effects model adds a between-study variance tau squared, estimated
 * from the excess heterogeneity Q, and reweights each study by the inverse of
 * its variance plus tau squared. It reports the pooled effect, its confidence
 * interval, and the I squared share of variation due to heterogeneity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) for k studies
 *   Space: O(1) beyond the displayed frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each study is a node at (effect, precision).
 *   - The pooled estimate is a pivot node at (pooled effect, total weight).
 *   - meta carries Q, tau squared, I squared, the pooled effect, and its CI.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Study {
    effect: number;
    variance: number;
}

const DEFAULT_STUDIES: Study[] = [
    { effect: 0.2, variance: 0.04 },
    { effect: 0.5, variance: 0.09 },
    { effect: 0.1, variance: 0.05 },
    { effect: 0.4, variance: 0.08 },
    { effect: 0.3, variance: 0.06 },
];

/** Build study nodes plus the pooled node. */
function makeEntities(studies: Study[], pooled: number, totalWeight: number): VisualEntity[] {
    const entities: VisualEntity[] = studies.map((study, index) => ({
        id: `study-${index}`,
        type: "node" as const,
        label: study.effect.toFixed(2),
        value: study.effect,
        state: "visited",
        x: study.effect,
        y: 1 / Math.max(study.variance, 1e-12),
        width: 0,
        height: 0,
        metadata: { index, effect: study.effect, variance: study.variance, weight: 1 / Math.max(study.variance, 1e-12) },
    }));
    entities.push({
        id: "pooled",
        type: "node",
        label: "pooled",
        value: pooled,
        state: "pivot",
        x: pooled,
        y: totalWeight,
        width: 0,
        height: 0,
        metadata: { pooled, totalWeight },
    });
    return entities;
}

/** The random-effects meta-analysis generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { studies?: Study[] } | null) ?? {};
    const studies =
        Array.isArray(task.studies) && task.studies.length > 0
            ? task.studies.filter(
                  (study): study is Study =>
                      study !== null &&
                      typeof study.effect === "number" &&
                      Number.isFinite(study.effect) &&
                      typeof study.variance === "number" &&
                      Number.isFinite(study.variance) &&
                      study.variance > 0,
              )
            : DEFAULT_STUDIES;
    const data = studies.length > 0 ? studies : DEFAULT_STUDIES;
    const k = data.length;

    let sumW = 0;
    let sumWY = 0;
    let sumWYY = 0;
    let sumW2 = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(data, 0, 0),
        edges: [],
        description: `Begin pooling ${k} studies with inverse-variance weights.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { k, sumW, fixedEffect: 0, Q: 0, tau2: 0, I2: 0, pooled: 0, se: 0, ciLow: 0, ciHigh: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(data, 0, 0),
        edges: [],
        description: `Process each study's effect and variance in turn.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { k, sumW, fixedEffect: 0, Q: 0, tau2: 0, I2: 0, pooled: 0, se: 0, ciLow: 0, ciHigh: 0 },
    };
    step += 1;

    for (let index = 0; index < data.length; index += 1) {
        const study = data[index] as Study;
        const weight = 1 / study.variance;
        sumW += weight;
        sumWY += weight * study.effect;
        sumWYY += weight * study.effect * study.effect;
        sumW2 += weight * weight;
        const fixedEffect = sumW > 0 ? sumWY / sumW : 0;
        yield {
            stepNumber: step,
            entities: makeEntities(data, fixedEffect, sumW),
            edges: [],
            description: `Study ${index + 1}: weight ${weight.toFixed(3)} and weighted effect ${(weight * study.effect).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { k, study: index + 1, sumW, sumWY, fixedEffect, Q: 0, tau2: 0, I2: 0, pooled: 0, se: 0, ciLow: 0, ciHigh: 0 },
        };
        step += 1;

        const Q = Math.max(0, sumWYY - (sumW > 0 ? (sumWY * sumWY) / sumW : 0));
        yield {
            stepNumber: step,
            entities: makeEntities(data, fixedEffect, sumW),
            edges: [],
            description: `Accumulate the deviation of study ${index + 1} into the heterogeneity Q = ${Q.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { k, study: index + 1, sumW, fixedEffect, Q, tau2: 0, I2: 0, pooled: 0, se: 0, ciLow: 0, ciHigh: 0 },
        };
        step += 1;
    }

    const fixedEffect = sumW > 0 ? sumWY / sumW : 0;
    const Q = Math.max(0, sumWYY - (sumW > 0 ? (sumWY * sumWY) / sumW : 0));
    const degrees = Math.max(0, k - 1);
    const scale = sumW - (sumW > 0 ? sumW2 / sumW : 0);
    const tau2 = scale > 0 ? Math.max(0, (Q - degrees) / scale) : 0;
    const I2 = Q > 0 ? Math.max(0, (Q - degrees) / Q) : 0;

    yield {
        stepNumber: step,
        entities: makeEntities(data, fixedEffect, sumW),
        edges: [],
        description: `Heterogeneity Q = ${Q.toFixed(4)} on ${degrees} degrees of freedom gives tau squared = ${tau2.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { k, Q, tau2, I2, fixedEffect, pooled: fixedEffect, se: 0, ciLow: 0, ciHigh: 0 },
    };
    step += 1;

    let sumStar = 0;
    let sumStarY = 0;
    data.forEach((study) => {
        const weight = 1 / (study.variance + tau2);
        sumStar += weight;
        sumStarY += weight * study.effect;
    });
    const pooled = sumStar > 0 ? sumStarY / sumStar : 0;
    const se = sumStar > 0 ? 1 / Math.sqrt(sumStar) : 0;
    const ciLow = pooled - 1.96 * se;
    const ciHigh = pooled + 1.96 * se;

    yield {
        stepNumber: step,
        entities: makeEntities(data, pooled, sumStar),
        edges: [],
        description: `Reweight by 1 / (v + tau squared) and pool to ${pooled.toFixed(4)} with standard error ${se.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { k, Q, tau2, I2, fixedEffect, pooled, se, ciLow, ciHigh },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(data, pooled, sumStar),
        edges: [],
        description: `Done: pooled effect ${pooled.toFixed(4)} with 95 percent CI [${ciLow.toFixed(4)}, ${ciHigh.toFixed(4)}], I squared ${(I2 * 100).toFixed(1)} percent.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { k, Q, tau2, I2, fixedEffect, pooled, se, ciLow, ciHigh, done: true },
    };
}

/** The random-effects meta-analysis module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Studies of the same question disagree, and some of that disagreement is real rather than sampling noise. A fixed-effect pool would ignore it and produce an overconfident answer. The random-effects model treats each study as estimating its own true effect drawn around a common mean, estimates how spread out those truths are, and then gives more balanced weights across studies.",
        invariants: [
            "Every study weight is positive and equals the inverse of its variance plus tau squared.",
            "Tau squared is zero exactly when the heterogeneity Q does not exceed its degrees of freedom.",
            "The pooled estimate lies between the smallest and largest study effects.",
        ],
        correctness:
            "The DerSimonian-Laird estimator matches the first two moments of Q: its expectation is (k-1) + tau squared times the scale factor C, so solving for tau squared and truncating at zero is a moment estimator. Given tau squared, the pooled effect is the minimum-variance unbiased linear combination under the random-effects model, and its standard error is the inverse square root of the total weight. When tau squared is positive, the reweighted heterogeneity sum equals exactly k-1 by construction, which is the defining property of the estimator.",
        complexityRationale:
            "Two passes over the studies accumulate the fixed-effect sums and then the random-effects weights, so the running time is linear in k. Only scalar accumulators are needed, giving constant working space aside from the emitted frames.",
        uses: [
            "Pooling clinical trial effect sizes",
            "Aggregating experimental results across labs",
            "Genome-wide and social-science evidence synthesis",
        ],
        references: [
            "DerSimonian and Laird, Meta-analysis in Clinical Trials, Controlled Clinical Trials, 1986",
            "Higgins, Thompson, Deeks, and Altman, Measuring Inconsistency in Meta-analyses, BMJ, 2003",
            "Borenstein, Hedges, Higgins, and Rothstein, Introduction to Meta-Analysis, Wiley, 2009",
        ],
        workedExample:
            "Five studies with effects (0.2, 0.5, 0.1, 0.4, 0.3) and variances (0.04, 0.09, 0.05, 0.08, 0.06) give inverse-variance weights (25, 11.1, 20, 12.5, 16.7). Their weighted mean is about 0.263 and Q is about 3.1. With four degrees of freedom the excess is small, so tau squared is near zero and the pooled estimate stays close to the fixed-effect value.",
    },
    id: "meta-analysis-random-effects",
    name: "Random-Effects Meta-Analysis",
    category: "statistics-probability",
    complexity: { time: "O(k)", space: "O(1)" },
    defaultInput: { studies: DEFAULT_STUDIES },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the weighted sums over all studies",
        "for each study with effect y and variance v",
        "add its inverse-variance weight and weighted effect",
        "accumulate its squared deviation into the heterogeneity Q",
        "estimate the between-study variance tau squared from Q",
        "reweight each study by v plus tau squared and pool",
        "done: report the pooled effect, its confidence interval, and I squared",
    ],
};

export default module;
