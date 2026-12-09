/**
 * mixup.ts - Mixup Data Augmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mixup builds virtual training examples by taking convex combinations of two
 * real examples, both inputs and labels. A mixing coefficient lambda is drawn
 * from a symmetric Beta distribution, the feature vectors are interpolated,
 * and the one-hot labels are blended the same way. Training on these soft
 * examples smooths the decision boundary and discourages overconfidence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d) for a d-dimensional feature vector, plus constant-time sampling
 *   Space: O(d) for the mixed example
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Bars show the feature vector at the current stage.
 *   - The mixing coefficient and the blended label are reported alongside.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MixupInput {
    featuresA?: number[];
    featuresB?: number[];
    labelA?: number;
    labelB?: number;
    alpha?: number;
    seed?: number;
}

/** Deterministic 32-bit PRNG (mulberry32). */
function makeRng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Marsaglia-Tsang gamma sampler with the shape < 1 boost. */
function sampleGamma(rng: () => number, shape: number): number {
    if (shape < 1) {
        return sampleGamma(rng, shape + 1) * Math.pow(Math.max(rng(), 1e-12), 1 / shape);
    }
    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);
    for (;;) {
        let x = 0;
        let v = 0;
        do {
            x = normal(rng);
            v = 1 + c * x;
        } while (v <= 0);
        v = v * v * v;
        const u = rng();
        if (u < 1 - 0.0331 * x * x * x * x) return d * v;
        if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
}

function sampleBeta(rng: () => number, alpha: number): number {
    const g1 = sampleGamma(rng, alpha);
    const g2 = sampleGamma(rng, alpha);
    return g1 / (g1 + g2 || 1);
}

function sigmoid(z: number): number {
    return 1 / (1 + Math.exp(-z));
}

function makeBars(values: number[], state: EntityState = "idle"): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MixupInput | null) ?? {};
    const featuresA = Array.isArray(task.featuresA) ? task.featuresA : [1, 2, 3];
    const featuresB = Array.isArray(task.featuresB) ? task.featuresB : [4, 0, 2];
    const labelA = typeof task.labelA === "number" ? task.labelA : 0;
    const labelB = typeof task.labelB === "number" ? task.labelB : 1;
    const alpha = typeof task.alpha === "number" ? Math.max(1e-3, task.alpha) : 0.4;
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const weights = [0.5, -1, 0.25];
    const bias = 0.1;
    const base = { lambda: 0, alpha, seed, labelA, labelB };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(featuresA, "idle"),
        edges: [],
        description: `Mixup with two ${featuresA.length}-dimensional examples, alpha = ${alpha}, seed = ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base },
    };
    step += 1;

    const rng = makeRng(seed);
    const lambda = sampleBeta(rng, alpha);
    yield {
        stepNumber: step,
        entities: makeBars(featuresA, "comparing"),
        edges: [],
        description: `Drew lambda = ${lambda.toFixed(4)} from Beta(${alpha}, ${alpha}).`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, lambda },
    };
    step += 1;

    const mixed = featuresA.map((value, i) => lambda * value + (1 - lambda) * (featuresB[i] ?? 0));
    yield {
        stepNumber: step,
        entities: makeBars(mixed, "active"),
        edges: [],
        description: `Mixed features: x = ${lambda.toFixed(3)} * x_i + ${(1 - lambda).toFixed(3)} * x_j.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, lambda, mixed },
    };
    step += 1;

    const mixedLabel = lambda * labelA + (1 - lambda) * labelB;
    yield {
        stepNumber: step,
        entities: makeBars(mixed, "active"),
        edges: [],
        description: `Mixed label: y = ${mixedLabel.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, lambda, mixed, mixedLabel },
    };
    step += 1;

    const score = mixed.reduce((sum, value, i) => sum + value * (weights[i] ?? 0), bias);
    const probability = sigmoid(score);
    yield {
        stepNumber: step,
        entities: makeBars(mixed, "active"),
        edges: [],
        description: `Model score z = ${score.toFixed(4)}, probability p = ${probability.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, lambda, mixed, mixedLabel, score, probability },
    };
    step += 1;

    const eps = 1e-12;
    const loss =
        -(mixedLabel * Math.log(Math.max(probability, eps)) +
          (1 - mixedLabel) * Math.log(Math.max(1 - probability, eps)));
    yield {
        stepNumber: step,
        entities: makeBars(mixed, "sorted"),
        edges: [],
        description: `Soft-label cross-entropy loss is ${loss.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, lambda, mixed, mixedLabel, score, probability, loss },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(mixed, "sorted"),
        edges: [],
        description: `Done: mixed example with lambda ${lambda.toFixed(4)} and loss ${loss.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, lambda, mixed, mixedLabel, probability, loss, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If the model should behave smoothly between two known examples, then a point halfway between them ought to have a label halfway between theirs. Mixup turns that assumption into training data: pick two examples at random, blend them with a coefficient, and ask the model to predict the blended label. Because the blended label is soft, the model learns to be uncertain between classes instead of sharply overconfident.",
        invariants: [
            "The mixed feature vector is a convex combination, so each coordinate lies between the two originals.",
            "The mixed label lies between the two labels whenever lambda is in [0, 1].",
            "For lambda = 1 the mixed example equals the first example exactly.",
        ],
        correctness:
            "By construction x = lambda x_i + (1 - lambda) x_j and y = lambda y_i + (1 - lambda) y_j. Convexity of the interval gives the bounds. The loss is the ordinary binary cross-entropy evaluated at the mixed soft target, so each frame is an exact arithmetic evaluation. The Beta sampler is the standard Marsaglia-Tsang gamma construction, and Beta(a, a) is symmetric around one half.",
        complexityRationale:
            "Sampling lambda is constant time, and interpolating the features and label touches each of the d coordinates once, so time and space are O(d).",
        uses: [
            "Image classification with strong regularization",
            "Speech recognition and text classification",
            "Any setting where calibrated, smooth predictions matter",
        ],
        references: [
            "Zhang et al., mixup: Beyond Empirical Risk Minimization, ICLR 2018",
            "Marsaglia and Tsang, A Simple Method for Generating Gamma Variables, ACM TOMS 2000",
        ],
        workedExample:
            "With x_i = [1, 2, 3], x_j = [4, 0, 2], labels 0 and 1, and lambda = 0.25, the mixed input is [3.25, 0.5, 2.25] and the mixed label is 0.75.",
    },
    id: "mixup",
    name: "Mixup",
    category: "ml-ai",
    complexity: { time: "O(d)", space: "O(d)" },
    defaultInput: { featuresA: [1, 2, 3], featuresB: [4, 0, 2], labelA: 0, labelB: 1, alpha: 0.4, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the two samples, their labels, and the mixing parameter alpha",
        "draw lambda from a Beta(alpha, alpha) distribution",
        "mix the feature vectors x = lambda x_i + (1 - lambda) x_j",
        "mix the labels y = lambda y_i + (1 - lambda) y_j",
        "compute the model score z = w . x + b and probability p = sigmoid(z)",
        "compute the soft-label cross-entropy loss",
        "done: report lambda and the mixed example",
    ],
};

export default module;
