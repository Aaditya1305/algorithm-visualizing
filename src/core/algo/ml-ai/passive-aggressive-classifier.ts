/**
 * passive-aggressive-classifier.ts - Passive-Aggressive Online Classifier
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The passive-aggressive algorithm is an online linear classifier for binary
 * labels. After each example it measures the hinge margin. If the margin is at
 * least one it stays passive and leaves the weights alone. If the margin is
 * violated it is aggressive and takes the smallest step that restores a unit
 * margin, scaled by the example's squared norm and a regularization constant C.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * n * d) for n examples in d dimensions
 *   Space: O(d) for the weight vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each labeled example is a node at its feature coordinates.
 *   - The weight vector is a separate node drawn in the same plane.
 *   - The current example is highlighted; meta carries the margin and mistakes.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Point {
    x: number;
    y: number;
    label: number;
}

/** Inner product of the weight vector with a point's features. */
function dot(w: number[], p: Point): number {
    return (w[0] ?? 0) * p.x + (w[1] ?? 0) * p.y;
}

/** Fraction of points whose predicted sign matches the label. */
function accuracy(points: Point[], w: number[]): number {
    if (points.length === 0) {
        return 0;
    }
    let correct = 0;
    for (const p of points) {
        const predicted = dot(w, p) >= 0 ? 1 : -1;
        if (predicted === p.label) {
            correct += 1;
        }
    }
    return correct / points.length;
}

/** Draw every example plus the weight node at w. */
function makeEntities(points: Point[], w: number[], current: number): VisualEntity[] {
    const entities: VisualEntity[] = points.map((p, i) => ({
        id: `pt-${i}`,
        type: "node" as const,
        label: p.label > 0 ? "+" : "-",
        value: [p.x, p.y, p.label],
        state: (i === current ? "comparing" : "visited") as EntityState,
        x: p.x,
        y: p.y,
        width: 0,
        height: 0,
        metadata: { index: i, label: p.label, x: p.x, y: p.y },
    }));
    entities.push({
        id: "w",
        type: "node",
        label: `w (${(w[0] ?? 0).toFixed(2)}, ${(w[1] ?? 0).toFixed(2)})`,
        value: [w[0] ?? 0, w[1] ?? 0],
        state: "active",
        x: w[0] ?? 0,
        y: w[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { w0: w[0] ?? 0, w1: w[1] ?? 0 },
    });
    return entities;
}

/** The passive-aggressive generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: number[][]; epochs?: number; C?: number } | null) ?? {};
    const raw = Array.isArray(task.points) && task.points.length > 0
        ? task.points
        : [
              [2, 2, 1],
              [1, 1, 1],
              [-1, -1, -1],
              [-2, -1, -1],
              [1, -1, 1],
              [-1, 1, -1],
          ];
    const points: Point[] = raw.map((row) => ({
        x: Number(row[0] ?? 0),
        y: Number(row[1] ?? 0),
        label: Number(row[2] ?? 1) >= 0 ? 1 : -1,
    }));
    const epochs = Math.max(1, Math.floor(Number(task.epochs ?? 3)) || 3);
    const C = Number.isFinite(Number(task.C)) ? Math.max(1e-6, Number(task.C)) : 1;

    const w = [0, 0];
    let mistakes = 0;
    let updates = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(points, w, -1),
        edges: [],
        description: `Initialize the weight vector to (0, 0) with C = ${C}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { w0: 0, w1: 0, margin: 0, accuracy: accuracy(points, w), mistakes, updates, epoch: 0, index: -1 },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(points, w, -1),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin: 0, accuracy: accuracy(points, w), mistakes, updates, epoch, index: -1 },
        };
        step += 1;

        for (let i = 0; i < points.length; i += 1) {
            const p = points[i] as Point;
            yield {
                stepNumber: step,
                entities: makeEntities(points, w, i),
                edges: [],
                description: `Visit example ${i + 1} with label ${p.label} at (${p.x}, ${p.y}).`,
                codeLineNumber: 2,
                layout: "point",
                meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin: 0, accuracy: accuracy(points, w), mistakes, updates, epoch, index: i },
            };
            step += 1;

            const margin = p.label * dot(w, p);
            yield {
                stepNumber: step,
                entities: makeEntities(points, w, i),
                edges: [],
                description: `Margin m = ${p.label} * (w . x) = ${margin.toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin, accuracy: accuracy(points, w), mistakes, updates, epoch, index: i },
            };
            step += 1;

            if (margin < 1) {
                const norm2 = p.x * p.x + p.y * p.y;
                const tau = (1 - margin) / (norm2 + 1 / (2 * C));
                w[0] = (w[0] ?? 0) + tau * p.label * p.x;
                w[1] = (w[1] ?? 0) + tau * p.label * p.y;
                updates += 1;
                if (margin < 0) {
                    mistakes += 1;
                }
                yield {
                    stepNumber: step,
                    entities: makeEntities(points, w, i),
                    edges: [],
                    description: `Margin violated, so take tau = ${tau.toFixed(4)} and move w to (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}).`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin, tau, accuracy: accuracy(points, w), mistakes, updates, epoch, index: i },
                };
            } else {
                yield {
                    stepNumber: step,
                    entities: makeEntities(points, w, i),
                    edges: [],
                    description: `Margin is already at least one, so leave w unchanged.`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin, accuracy: accuracy(points, w), mistakes, updates, epoch, index: i },
                };
            }
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, w, -1),
        edges: [],
        description: `Finished with w = (${(w[0] ?? 0).toFixed(4)}, ${(w[1] ?? 0).toFixed(4)}), ${mistakes} mistakes, and ${updates} updates.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { w0: w[0] ?? 0, w1: w[1] ?? 0, margin: 0, accuracy: accuracy(points, w), mistakes, updates, epoch: epochs, index: -1, converged: true },
    };
}

/** The passive-aggressive classifier module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When an example is already classified with a comfortable margin, do nothing. When it is not, make the smallest change to the weights that fixes it, then get back to being passive. The size of that change depends on how badly the margin was missed and on how long the example is.",
        invariants: [
            "The weights change only on examples whose hinge margin is below one.",
            "Each update is the minimum-norm step that raises the violated margin to one.",
            "A larger regularization constant C allows a larger step for the same violation.",
        ],
        correctness:
            "The update solves a constrained problem: move w as little as possible while forcing the margin of the current example to one. Its Lagrangian gives tau equal to the hinge loss divided by the squared norm plus one over two C, which is exactly the step applied. Every step therefore reduces the hinge loss of the current example to zero while penalizing the movement of w, and repeated passes minimize the aggregate regularized hinge objective.",
        complexityRationale:
            "Each example costs one inner product and one vector update in d dimensions, so an epoch is O(n d) and the full run is O(epochs n d). Only the d weights are stored, giving O(d) space.",
        uses: [
            "Streaming text classification with millions of sparse features",
            "Online learning where data arrives one example at a time",
            "A fast baseline before training a heavier margin model",
        ],
        references: [
            "Crammer, Dekel, Keshet, Shalev-Shwartz, and Singer, Online Passive-Aggressive Algorithms, 2006",
            "Shalev-Shwartz, Online Learning and Online Convex Optimization, 2012",
        ],
        workedExample:
            "With w = (0, 0) and the example x = (2, 2) labeled +1, the margin is 0 and the norm squared is 8. For C = 1 the step size is 1 / (8 + 0.5) = 0.1176, so w becomes (0.235, 0.235). The next visit to the same example already has margin 0.94, so the following step is much smaller.",
    },
    id: "passive-aggressive-classifier",
    name: "Passive-Aggressive Classifier",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * d)", space: "O(d)" },
    defaultInput: {
        points: [
            [2, 2, 1],
            [1, 1, 1],
            [-1, -1, -1],
            [-2, -1, -1],
            [1, -1, 1],
            [-1, 1, -1],
        ],
        epochs: 3,
        C: 1,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the weight vector w to zero",
        "for each training epoch",
        "for each labeled example (x, y)",
        "compute the margin m = y * (w · x)",
        "if m < 1, update w by adding (1 - m) / (||x||^2 + 1/(2C)) times y * x",
        "otherwise leave w unchanged",
        "done: report w and the number of mistakes",
    ],
};

export default module;
