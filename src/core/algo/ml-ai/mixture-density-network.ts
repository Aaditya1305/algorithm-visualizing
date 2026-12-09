/**
 * mixture-density-network.ts - Mixture Density Network Output
 *
 * A mixture density network predicts a whole conditional distribution instead
 * of a single value. For an input x it outputs K mixing weights, K means, and
 * K standard deviations, and the conditional density is the weighted sum of
 * K Gaussians. This module evaluates that mixture over a grid of targets,
 * computes the responsibilities of each component, and reports the negative
 * log-likelihood used for training.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Gaussian probability density. */
export function gaussianPdf(y: number, mean: number, sigma: number): number {
    const safe = Math.max(sigma, 1e-12);
    const z = (y - mean) / safe;
    return Math.exp(-0.5 * z * z) / (safe * Math.sqrt(2 * Math.PI));
}

/** Weighted mixture density at a target value. */
export function mixtureDensity(
    y: number,
    weights: number[],
    means: number[],
    sigmas: number[],
): number {
    return weights.reduce(
        (sum, weight, k) => sum + weight * gaussianPdf(y, means[k] ?? 0, sigmas[k] ?? 1),
        0,
    );
}

function makeCells(
    components: number[][],
    density: number[],
    revealedCols: number,
    activeRow: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    components.forEach((row, r) => {
        for (let c = 0; c < 4; c += 1) {
            const shown = c <= revealedCols;
            const value = c < 3 ? (row[c] ?? 0) : (density[r] ?? 0);
            const state: EntityState = r === activeRow ? "comparing" : shown ? "sorted" : "idle";
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: shown ? `${c < 3 ? `c${c + 1}` : "p"} ${value.toFixed(4)}` : "?",
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as
            | {
                  weights?: number[];
                  means?: number[];
                  sigmas?: number[];
                  yValues?: number[];
                  y?: number;
              }
            | null) ?? {};
    const rawWeights =
        Array.isArray(task.weights) && task.weights.length > 0 ? task.weights : [0.5, 0.3, 0.2];
    const means =
        Array.isArray(task.means) && task.means.length === rawWeights.length
            ? task.means
            : [-1, 0, 2];
    const sigmas =
        Array.isArray(task.sigmas) && task.sigmas.length === rawWeights.length
            ? task.sigmas.map((sigma) => Math.max(sigma, 1e-6))
            : [0.6, 0.5, 1.0];
    const yValues =
        Array.isArray(task.yValues) && task.yValues.length > 0
            ? task.yValues
            : [-2, -1, 0, 1, 2, 3];
    const target = typeof task.y === "number" ? task.y : 0.5;
    const k = rawWeights.length;

    const weightSum = rawWeights.reduce((sum, value) => sum + Math.max(0, value), 0) || 1;
    const weights = rawWeights.map((value) => Math.max(0, value) / weightSum);

    const components: number[][] = yValues.map(() => Array.from({ length: k }, () => 0));
    const density: number[] = yValues.map(() => 0);

    const targetDensity = mixtureDensity(target, weights, means, sigmas);
    const responsibilities = weights.map(
        (weight, index) => (weight * gaussianPdf(target, means[index] ?? 0, sigmas[index] ?? 1)) / (targetDensity || 1),
    );
    const loss = -Math.log(Math.max(targetDensity, 1e-12));
    const activeRow = yValues.findIndex((value) => value >= target);
    const metaBase = { weights, means, sigmas, yValues, target, targetDensity, responsibilities, loss };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(components, density, -1, -1),
        edges: [],
        description: `For input x the network proposes ${k} Gaussian components; evaluate p(y|x) over ${yValues.length} targets.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(components, density, -1, -1),
        edges: [],
        description: `Normalize the mixing weights to ${weights.map((w) => w.toFixed(3)).join(", ")}, summing to one.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase },
    };
    step += 1;

    for (let component = 0; component < k; component += 1) {
        yValues.forEach((y, row) => {
            const values = components[row] ?? [];
            values[component] =
                (weights[component] ?? 0) * gaussianPdf(y, means[component] ?? 0, sigmas[component] ?? 1);
            components[row] = values;
        });
        yield {
            stepNumber: step,
            entities: makeCells(components, density, component, -1),
            edges: [],
            description: `Component ${component + 1}: weight ${(weights[component] ?? 0).toFixed(3)}, mean ${(means[component] ?? 0).toFixed(3)}, sigma ${(sigmas[component] ?? 0).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...metaBase, component },
        };
        step += 1;
    }

    yValues.forEach((_y, row) => {
        density[row] = components[row]?.reduce((sum, value) => sum + value, 0) ?? 0;
    });
    yield {
        stepNumber: step,
        entities: makeCells(components, density, 3, activeRow),
        edges: [],
        description: "Sum the weighted Gaussians row by row to get the mixture density p(y|x).",
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...metaBase, density },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(components, density, 3, activeRow),
        edges: [],
        description: `At y=${target.toFixed(2)} the responsibilities are ${responsibilities.map((r) => r.toFixed(3)).join(", ")} and they sum to one.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...metaBase, density, activeRow },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(components, density, 3, activeRow),
        edges: [],
        description: `Negative log-likelihood at the target: -log(${targetDensity.toFixed(5)}) = ${loss.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...metaBase, density },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(components, density, 3, -1),
        edges: [],
        description: "Done: the mixture density and per-component responsibilities describe the full conditional distribution.",
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...metaBase, density, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Regression that predicts a single number fails when one input can map to several plausible outputs. A mixture density network instead predicts the parameters of a small mixture of Gaussians: how many modes there are, where each sits, how wide each is, and how much each contributes. The result is a flexible, multimodal conditional density.",
        invariants: [
            "The mixing weights are nonnegative and sum to one.",
            "Each component is a normalized Gaussian density.",
            "The responsibilities of the components at any target sum to one.",
        ],
        correctness:
            "The conditional density is defined as sum_k pi_k N(y; mu_k, sigma_k), a convex combination of normalized densities, so it is itself normalized. The responsibility r_k is the posterior probability of component k given y, and by construction sum_k r_k = (sum_k pi_k N_k) / p(y) = 1. The negative log-likelihood is the exact training objective for maximum likelihood.",
        complexityRationale:
            "Evaluating K components at M targets costs O(K M) time and O(K M) space for the component table, plus O(K) for the responsibilities.",
        uses: [
            "Multimodal regression such as trajectory and handwriting prediction",
            "Density estimation for inverse problems with several solutions",
            "Uncertainty-aware forecasting where confidence varies by input",
        ],
        references: [
            "Bishop, Mixture Density Networks, Aston University Technical Report, 1994",
            "Bishop, Pattern Recognition and Machine Learning, Chapter 5, 2006",
        ],
        workedExample:
            "With weights 0.5, 0.3, 0.2, means -1, 0, 2, and sigmas 0.6, 0.5, 1.0, at y = 0.5 the first component contributes about 0.5 * 0.0175, the second about 0.3 * 0.484, and the third about 0.2 * 0.129, so the mixture density is about 0.18 and the responsibilities are roughly 0.05, 0.81, 0.14.",
    },
    id: "mixture-density-network",
    name: "Mixture Density Network",
    category: "ml-ai",
    complexity: { time: "O(K M)", space: "O(K M)" },
    defaultInput: {
        weights: [0.5, 0.3, 0.2],
        means: [-1, 0, 2],
        sigmas: [0.6, 0.5, 1.0],
        yValues: [-2, -1, 0, 1, 2, 3],
        y: 0.5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "for an input x a network outputs K weights pi_k, means mu_k, and standard deviations sigma_k",
        "normalize the mixing weights so they sum to one",
        "for each component k and target y, evaluate the Gaussian density N(y; mu_k, sigma_k)",
        "weight each density by pi_k and sum over k to get p(y|x)",
        "compute the responsibility r_k = pi_k N(y; mu_k, sigma_k) / p(y|x) at a chosen y",
        "the training loss is the negative log-likelihood -log p(y|x)",
        "done: report the mixture density and the responsibilities",
    ],
};

export default module;
