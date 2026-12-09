/**
 * label-smoothing.ts - Label Smoothing Regularization
 *
 * A classifier trained with a one-hot target pushes the correct logit toward
 * infinity. Label smoothing replaces the target with a mixture of the one-hot
 * label and the uniform distribution:
 *
 *     q[i] = epsilon / K + (1 - epsilon) * [i == trueClass]
 *
 * The cross-entropy loss is -sum q log p, and its gradient with respect to the
 * logits is simply p - q. The softened target caps how confident the model can
 * become and usually improves calibration.
 *
 * Time O(K) for K classes; space O(K) for the probability, target, and gradient
 * rows.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Numerically stable softmax of the logits. */
export function softmax(logits: number[]): number[] {
    if (logits.length === 0) return [];
    const max = Math.max(...logits);
    const exps = logits.map((z) => Math.exp(z - max));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((e) => (total > 0 ? e / total : 1 / logits.length));
}

export interface LabelSmoothingResult {
    probs: number[];
    targets: number[];
    loss: number;
    gradient: number[];
}

/** Softmax probabilities, smoothed targets, cross-entropy, and logit gradient. */
export function labelSmoothing(logits: number[], trueClass: number, epsilon: number): LabelSmoothingResult {
    const k = logits.length;
    const probs = softmax(logits);
    const clamped = Math.min(1, Math.max(0, epsilon));
    const cls = Math.min(k - 1, Math.max(0, Math.floor(trueClass)));
    const targets = probs.map((_, i) => clamped / k + (i === cls ? 1 - clamped : 0));
    const loss = targets.reduce((acc, q, i) => acc - q * Math.log(Math.max(1e-12, probs[i] as number)), 0);
    const gradient = probs.map((p, i) => p - (targets[i] as number));
    return { probs, targets, loss, gradient };
}

/** Build the class table, revealing rows up to `revealedRows`. */
function makeCells(
    logits: number[],
    probs: number[],
    targets: number[],
    gradient: number[],
    revealedRows: number,
    activeRow: number,
): VisualEntity[] {
    const rows = ["logit", "p", "q", "p-q"];
    const source = [logits, probs, targets, gradient];
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < logits.length; col += 1) {
            const shown = row < revealedRows;
            let state: EntityState = "idle";
            if (shown) state = row === activeRow ? "comparing" : "sorted";
            const value = (source[row]?.[col] as number) ?? 0;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: shown ? `${rows[row]} ${value.toFixed(4)}` : `${rows[row]} ?`,
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, className: col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { logits?: number[]; trueClass?: number; epsilon?: number } | null) ?? {};
    const logits = Array.isArray(task.logits) && task.logits.length > 0
        ? task.logits.filter((v): v is number => Number.isFinite(v))
        : [2, 1, 0.1, -1];
    const values = logits.length > 0 ? logits : [2, 1, 0.1, -1];
    const trueClass = typeof task.trueClass === "number" ? task.trueClass : 0;
    const epsilon = typeof task.epsilon === "number" ? task.epsilon : 0.1;
    const result = labelSmoothing(values, trueClass, epsilon);
    const k = values.length;
    const cls = Math.min(k - 1, Math.max(0, Math.floor(trueClass)));
    const clamped = Math.min(1, Math.max(0, epsilon));
    const metaBase = { classes: k, trueClass: cls, epsilon: clamped };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 1, 0),
        edges: [],
        description: `Label smoothing over ${k} classes with epsilon ${clamped}, true class ${cls}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: metaBase,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 2, 1),
        edges: [],
        description: `Softmax probabilities ${result.probs.map((p) => p.toFixed(3)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase, probs: result.probs },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 3, 2),
        edges: [],
        description: `Smoothed targets ${result.targets.map((q) => q.toFixed(3)).join(", ")} sum to ${result.targets.reduce((a, b) => a + b, 0).toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...metaBase, probs: result.probs, targets: result.targets },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 3, -1),
        edges: [],
        description: `Cross-entropy loss -sum q log p = ${result.loss.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...metaBase, loss: result.loss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 4, 3),
        edges: [],
        description: `Gradient with respect to the logits is p - q = ${result.gradient.map((g) => g.toFixed(3)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...metaBase, loss: result.loss, gradient: result.gradient },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, result.probs, result.targets, result.gradient, 4, -1),
        edges: [],
        description: `Done: loss ${result.loss.toFixed(6)}; the smoothed target caps the best achievable confidence.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...metaBase, loss: result.loss, gradient: result.gradient },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A one-hot target tells the model that every other class is impossible, so the loss keeps rewarding ever larger logit gaps even after the answer is already right. Blending the target with a little uniform probability says instead that the wrong classes are merely very unlikely, which stops the push earlier. The model still prefers the true class, but it no longer needs to be absurdly certain.",
        invariants: [
            "The smoothed target is a probability distribution: all entries are positive and sum to one.",
            "With epsilon zero the target is exactly one-hot.",
            "The gradient p - q sums to zero because both p and q are distributions.",
        ],
        correctness:
            "The softmax is the gradient of the log-sum-exp normalization, and differentiating the cross-entropy -sum q log softmax(z) with respect to a logit gives softmax(z) minus q, the standard result. Since q is a convex combination of a one-hot vector and the uniform vector, it is always a valid distribution. Setting epsilon to zero recovers ordinary cross-entropy, whose value at the true class is minus the log probability.",
        complexityRationale:
            "The softmax, the target, the loss, and the gradient each touch all K classes a constant number of times, so the cost is linear in the number of classes and the stored rows are also linear.",
        uses: [
            "Image classification with deep convolutional networks",
            "Improving calibration and reducing overconfidence in language models",
            "Training detectors where labels are noisy at the boundaries",
        ],
        references: [
            "C. Szegedy et al., Rethinking the Inception Architecture for Computer Vision, CVPR 2016",
            "G. Pereyra et al., Regularizing Neural Networks by Penalizing Confident Output Distributions, ICLR 2017",
        ],
        workedExample:
            "With logits [2, 1, 0.1, -1] the softmax is about [0.66, 0.24, 0.10, 0.03]. For true class 0 and epsilon 0.1 the target is [0.925, 0.025, 0.025, 0.025], and the loss is about 0.46, higher than the plain cross-entropy of 0.42 because the target spreads mass to the other classes.",
    },
    id: "label-smoothing",
    name: "Label Smoothing",
    category: "ml-ai",
    complexity: { time: "O(K)", space: "O(K)" },
    defaultInput: { logits: [2, 1, 0.1, -1], trueClass: 0, epsilon: 0.1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the logits, the true class, and the smoothing epsilon",
        "compute the softmax probabilities p from the logits",
        "set the smoothed target q to 1 - epsilon on the true class and epsilon/K elsewhere",
        "compute the cross-entropy loss = -sum q log p",
        "compute the gradient with respect to the logits as p - q",
        "done: report the loss and the gradient",
    ],
};

export default module;
