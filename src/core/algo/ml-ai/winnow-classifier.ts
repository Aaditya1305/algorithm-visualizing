/**
 * winnow-classifier.ts - Winnow Multiplicative-Weight Classifier
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Winnow is an online linear classifier for binary features. It starts with
 * every feature weight equal to one and predicts positive when the weighted
 * sum of active features reaches a threshold. After a mistake it multiplies
 * the weights of active features by alpha for a positive label or by beta for
 * a negative one, so relevant features gain influence exponentially while
 * irrelevant ones fade. Unlike the additive perceptron, one update can change
 * a weight by a factor rather than a fixed amount.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * d) for m examples with d features
 *   Space: O(d) for the weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature weight, labeled with its current value.
 *   - Active features are comparing; updated features are swapped.
 *   - meta carries the score, prediction, label, and mistake count.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    features: number[];
    label: number;
}

const DEFAULT_EXAMPLES: Example[] = [
    { features: [1, 0, 1, 0], label: 1 },
    { features: [0, 1, 0, 1], label: -1 },
    { features: [1, 1, 0, 0], label: 1 },
    { features: [1, 0, 1, 1], label: 1 },
    { features: [0, 1, 1, 0], label: -1 },
    { features: [1, 1, 1, 0], label: -1 },
];

/** Build weight bars, marking active and just-updated features. */
function makeBars(weights: number[], active: number[], updated: number[]): VisualEntity[] {
    return weights.map((weight, index) => {
        let state: EntityState = "idle";
        if (updated.includes(index)) {
            state = "swapped";
        } else if (active.includes(index)) {
            state = "comparing";
        }
        return {
            id: `weight-${index}`,
            type: "bar" as const,
            label: `w${index + 1}=${weight.toFixed(3)}`,
            value: weight,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, weight, active: active.includes(index) },
        };
    });
}

/** The Winnow generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { examples?: Example[]; alpha?: number; beta?: number; threshold?: number } | null
    ) ?? {};
    const examples =
        Array.isArray(task.examples) && task.examples.length > 0
            ? task.examples.filter(
                  (example): example is Example =>
                      example !== null &&
                      Array.isArray(example.features) &&
                      typeof example.label === "number",
              )
            : DEFAULT_EXAMPLES;
    const dimensions = Math.max(1, ...examples.map((example) => example.features.length));
    const alpha = typeof task.alpha === "number" && task.alpha > 1 ? task.alpha : 2;
    const beta = typeof task.beta === "number" && task.beta > 0 && task.beta < 1 ? task.beta : 0.5;
    const threshold = typeof task.threshold === "number" ? task.threshold : dimensions / 2;

    let weights: number[] = new Array<number>(dimensions).fill(1);
    let mistakes = 0;
    let correct = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(weights, [], []),
        edges: [],
        description: `Start with all ${dimensions} feature weights at one, threshold ${threshold}, alpha ${alpha}, beta ${beta}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { example: 0, mistakes, correct, accuracy: 0, weights: [...weights] },
    };
    step += 1;

    for (let exampleIndex = 0; exampleIndex < examples.length; exampleIndex += 1) {
        const example = examples[exampleIndex] as Example;
        const active = example.features
            .map((value, index) => (value !== 0 ? index : -1))
            .filter((index) => index >= 0);
        yield {
            stepNumber: step,
            entities: makeBars(weights, active, []),
            edges: [],
            description: `Example ${exampleIndex + 1}: features ${active.map((index) => index + 1).join(", ") || "none"} with label ${example.label}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { example: exampleIndex + 1, mistakes, correct, accuracy: correct / Math.max(1, exampleIndex), weights: [...weights] },
        };
        step += 1;

        const score = active.reduce((acc, index) => acc + (weights[index] ?? 0), 0);
        yield {
            stepNumber: step,
            entities: makeBars(weights, active, []),
            edges: [],
            description: `Weighted score of active features is ${score.toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { example: exampleIndex + 1, score, mistakes, correct, accuracy: correct / Math.max(1, exampleIndex), weights: [...weights] },
        };
        step += 1;

        const prediction = score >= threshold ? 1 : -1;
        const mistake = prediction !== example.label;
        yield {
            stepNumber: step,
            entities: makeBars(weights, active, []),
            edges: [],
            description: `Prediction ${prediction} compared with label ${example.label}${mistake ? ": a mistake" : ": correct"}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { example: exampleIndex + 1, score, prediction, label: example.label, mistake, mistakes, correct, accuracy: correct / Math.max(1, exampleIndex), weights: [...weights] },
        };
        step += 1;

        if (mistake) {
            mistakes += 1;
            if (example.label > 0) {
                yield {
                    stepNumber: step,
                    entities: makeBars(weights, active, []),
                    edges: [],
                    description: `The label is positive, so promote the active features.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { example: exampleIndex + 1, mistake, mistakes, correct, weights: [...weights] },
                };
                step += 1;
                weights = weights.map((weight, index) => (active.includes(index) ? weight * alpha : weight));
                yield {
                    stepNumber: step,
                    entities: makeBars(weights, active, active),
                    edges: [],
                    description: `Multiply active weights by alpha = ${alpha}.`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { example: exampleIndex + 1, mistake, mistakes, correct, weights: [...weights] },
                };
                step += 1;
            } else {
                weights = weights.map((weight, index) => (active.includes(index) ? weight * beta : weight));
                yield {
                    stepNumber: step,
                    entities: makeBars(weights, active, active),
                    edges: [],
                    description: `The label is negative, so demote the active features by beta = ${beta}.`,
                    codeLineNumber: 6,
                    layout: "array",
                    meta: { example: exampleIndex + 1, mistake, mistakes, correct, weights: [...weights] },
                };
                step += 1;
            }
        } else {
            correct += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(weights, [], []),
        edges: [],
        description: `Done: ${mistakes} mistakes and ${correct} correct predictions; final weights ${weights.map((weight) => weight.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { example: examples.length, mistakes, correct, accuracy: correct / Math.max(1, examples.length), weights: [...weights], done: true },
    };
}

/** The Winnow module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "With binary features, a feature is either present or absent, so the useful question is how much each one should count. Winnow keeps strictly positive weights and multiplies them after mistakes: an active feature that pushed toward the wrong answer is scaled up or down by a constant factor. Repeated mistakes compound, so a few updates separate relevant features from noise.",
        invariants: [
            "Every weight stays strictly positive for alpha and beta greater than zero.",
            "A weight changes only when its feature is active on a mistaken example.",
            "For a positive mistake active weights are multiplied by alpha, for a negative mistake by beta.",
        ],
        correctness:
            "Winnow minimizes an exponential loss on linearly separable binary data with a multiplicative update. Each update is the exponential-weights step that increases the weight of features correlated with the correct label. When alpha times beta equals one the weights stay normalized, and the classic analysis bounds the number of mistakes by O((r/theta)^2 log d), where r bounds the examples and theta the margin of a separating vector, so the classifier converges on separable data.",
        complexityRationale:
            "Each example touches only its active features, so one pass over m examples with at most d active features costs O(m d). The weight vector and a few counters need O(d) space, independent of the number of examples.",
        uses: [
            "Text categorization with sparse binary term features",
            "Online spam and abuse filtering",
            "Streaming classification where data arrives one example at a time",
        ],
        references: [
            "Littlestone, Learning Quickly When Irrelevant Attributes Abound: A New Linear-Threshold Algorithm, Machine Learning, 1988",
            "Littlestone and Warmuth, The Weighted Majority Algorithm, Information and Computation, 1994",
        ],
        workedExample:
            "Starting from weights (1, 1, 1, 1) with threshold two, the example (1, 0, 1, 0) labeled positive scores two and is correct. The next example (0, 1, 0, 1) labeled negative also scores two, but the threshold predicts positive, so it is a mistake and the active weights are halved to (1, 0.5, 1, 0.5). Future scores for that pattern drop to one.",
    },
    id: "winnow-classifier",
    name: "Winnow Classifier",
    category: "ml-ai",
    complexity: { time: "O(m * d)", space: "O(d)" },
    defaultInput: { examples: DEFAULT_EXAMPLES, alpha: 2, beta: 0.5, threshold: 2 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize every feature weight to one and set the threshold",
        "for each training example (x, y)",
        "compute the score as the weighted sum of active features",
        "predict positive when the score reaches the threshold",
        "if the prediction is wrong and y is positive",
        "multiply the weights of active features by alpha",
        "if the prediction is wrong and y is negative, multiply them by beta",
        "done: report the final weights and the mistake count",
    ],
};

export default module;
