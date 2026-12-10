/**
 * quadratic-discriminant-analysis.ts - Quadratic Discriminant Analysis (QDA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * QDA models each class as its own multivariate Gaussian with a full
 * covariance matrix. A new point is assigned to the class whose Gaussian
 * posterior is largest. Because every class keeps its own covariance, the
 * decision boundary between two classes is a general conic (a line, ellipse,
 * parabola, or hyperbola) rather than the single straight line produced by
 * linear discriminant analysis.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d^2 + c * d^3) for n points, d features, and c classes
 *   Space: O(c * d^2) for the per-class means and covariance matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each training point is a node at its feature coordinates.
 *   - The class mean is a labeled pivot node.
 *   - During classification, the query point is highlighted and edges to the
 *     class means carry the discriminant score.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface QdaInput {
    points?: Point[];
    labels?: number[];
    ridge?: number;
}

interface ClassStats {
    label: number;
    count: number;
    prior: number;
    mean: Point;
    covariance: [number, number, number, number];
    inverse: [number, number, number, number];
    determinant: number;
    logDet: number;
}

function toPoint(value: unknown, fallback: Point): Point {
    if (!Array.isArray(value) || value.length < 2) {
        return fallback;
    }
    const x = Number(value[0]);
    const y = Number(value[1]);
    return [Number.isFinite(x) ? x : fallback[0], Number.isFinite(y) ? y : fallback[1]];
}

function invert2x2(matrix: [number, number, number, number]): {
    inverse: [number, number, number, number];
    determinant: number;
} {
    const [a, b, c, d] = matrix;
    let determinant = a * d - b * c;
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
        determinant = 1e-12;
    }
    return {
        inverse: [d / determinant, -b / determinant, -c / determinant, a / determinant],
        determinant,
    };
}

/** Quadratic form (x - mean)^T Sigma^-1 (x - mean). */
function quadraticForm(point: Point, mean: Point, inverse: [number, number, number, number]): number {
    const dx = point[0] - mean[0];
    const dy = point[1] - mean[1];
    return dx * (inverse[0] * dx + inverse[1] * dy) + dy * (inverse[2] * dx + inverse[3] * dy);
}

function discriminant(point: Point, stats: ClassStats): number {
    return (
        Math.log(Math.max(stats.prior, 1e-12)) -
        0.5 * stats.logDet -
        0.5 * quadraticForm(point, stats.mean, stats.inverse)
    );
}

function makeEntities(
    points: Point[],
    labels: number[],
    stats: ClassStats[],
    activeClass: number,
    query: number,
    predictions: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) => {
        let state: EntityState = "unvisited";
        if (index === query) {
            state = predictions[index] === labels[index] ? "sorted" : "error";
        } else if (activeClass >= 0 && labels[index] === activeClass) {
            state = "highlight";
        } else if (predictions[index] !== undefined && predictions[index] >= 0) {
            state = "visited";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}:${labels[index] ?? 0}`,
            value: [point[0], point[1]],
            state,
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: {
                index,
                classLabel: labels[index] ?? 0,
                role: "point",
                predicted: predictions[index] ?? -1,
                correct: predictions[index] === labels[index],
            },
        };
    });
    for (const classStats of stats) {
        entities.push({
            id: `mean-${classStats.label}`,
            type: "node",
            label: `mu ${classStats.label}`,
            value: [classStats.mean[0], classStats.mean[1]],
            state: activeClass === classStats.label ? "pivot" : "visited",
            x: classStats.mean[0],
            y: classStats.mean[1],
            width: 0,
            height: 0,
            metadata: {
                classLabel: classStats.label,
                role: "mean",
                prior: classStats.prior,
                determinant: classStats.determinant,
            },
        });
    }
    return entities;
}

function makeEdges(query: number, stats: ClassStats[], points: Point[]): VisualEdge[] {
    const point = points[query];
    if (!point) {
        return [];
    }
    return stats.map((classStats) => ({
        id: `edge-${query}-${classStats.label}`,
        sourceId: `point-${query}`,
        targetId: `mean-${classStats.label}`,
        label: discriminant(point, classStats).toFixed(3),
        state: "comparing",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QdaInput | null) ?? {};
    const rawPoints = Array.isArray(task.points) ? task.points : [
        [1.0, 1.1],
        [1.4, 0.8],
        [0.7, 1.6],
        [1.8, 1.4],
        [5.0, 5.2],
        [5.8, 4.7],
        [4.6, 5.7],
        [6.2, 6.0],
    ];
    const points: Point[] = rawPoints.map((value) => toPoint(value, [0, 0]));
    const rawLabels = Array.isArray(task.labels) ? task.labels : [0, 0, 0, 0, 1, 1, 1, 1];
    const labels = points.map((_point, index) => (Number(rawLabels[index]) === 1 ? 1 : 0));
    const ridge = Math.max(1e-9, typeof task.ridge === "number" ? task.ridge : 1e-3);
    const classLabels = Array.from(new Set(labels)).sort((a, b) => a - b);
    const stats: ClassStats[] = [];

    let step = 0;
    const emit = (
        line: number,
        description: string,
        activeClass: number,
        query: number,
        predictions: number[],
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(points, labels, stats, activeClass, query, predictions),
            edges: query >= 0 ? makeEdges(query, stats, points) : [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                classes: classLabels.length,
                points: points.length,
                ridge,
                priors: stats.map((s) => s.prior),
                means: stats.map((s) => [s.mean[0], s.mean[1]]),
                determinants: stats.map((s) => s.determinant),
                covariances: stats.map((s) => [s.covariance[0], s.covariance[1], s.covariance[2], s.covariance[3]]),
                inverses: stats.map((s) => [s.inverse[0], s.inverse[1], s.inverse[2], s.inverse[3]]),
                activeClass,
                query,
                predicted: predictions[query] ?? -1,
                trueLabel: query >= 0 ? labels[query] ?? 0 : -1,
                scores: query >= 0 ? stats.map((s) => discriminant(points[query]!, s)) : [],
                accuracy:
                    predictions.length > 0
                        ? predictions.filter((p, i) => p === labels[i]).length / points.length
                        : 0,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `QDA on ${points.length} points in ${classLabels.length} classes; estimate a prior, mean, and covariance for each class.`, -1, -1, []);

    for (const label of classLabels) {
        const members = points.filter((_point, index) => labels[index] === label);
        const count = members.length;
        const prior = count / Math.max(1, points.length);
        const mean: Point = [
            members.reduce((sum, point) => sum + point[0], 0) / Math.max(1, count),
            members.reduce((sum, point) => sum + point[1], 0) / Math.max(1, count),
        ];
        let sxx = 0;
        let sxy = 0;
        let syy = 0;
        for (const point of members) {
            const dx = point[0] - mean[0];
            const dy = point[1] - mean[1];
            sxx += dx * dx;
            sxy += dx * dy;
            syy += dy * dy;
        }
        sxx = sxx / Math.max(1, count) + ridge;
        sxy = sxy / Math.max(1, count);
        syy = syy / Math.max(1, count) + ridge;
        const covariance: [number, number, number, number] = [sxx, sxy, sxy, syy];
        const { inverse, determinant } = invert2x2(covariance);
        const classStats: ClassStats = {
            label,
            count,
            prior,
            mean,
            covariance,
            inverse,
            determinant,
            logDet: Math.log(Math.abs(determinant)),
        };
        stats.push(classStats);

        yield emit(1, `Class ${label}: ${count} of ${points.length} points, so its prior is ${prior.toFixed(3)}.`, label, -1, []);
        yield emit(2, `Class ${label} mean is (${mean[0].toFixed(3)}, ${mean[1].toFixed(3)}).`, label, -1, []);
        yield emit(
            3,
            `Class ${label} covariance is [[${sxx.toFixed(3)}, ${sxy.toFixed(3)}], [${sxy.toFixed(3)}, ${syy.toFixed(3)}]] after the ridge ${ridge}.`,
            label,
            -1,
            [],
        );
        yield emit(
            4,
            `Invert the class ${label} covariance: determinant ${determinant.toFixed(5)}, so the quadratic term is ready.`,
            label,
            -1,
            [],
        );
    }

    const predictions: number[] = new Array<number>(points.length).fill(-1);
    for (let index = 0; index < points.length; index += 1) {
        const point = points[index]!;
        const scores = stats.map((classStats) => discriminant(point, classStats));
        let best = 0;
        for (let c = 1; c < scores.length; c += 1) {
            if ((scores[c] ?? -Infinity) > (scores[best] ?? -Infinity)) {
                best = c;
            }
        }
        predictions[index] = stats[best]?.label ?? 0;
        const scoreText = stats.map((s, c) => `class ${s.label}: ${(scores[c] ?? 0).toFixed(3)}`).join(", ");
        yield emit(5, `Point ${index} scores: ${scoreText}.`, -1, index, [...predictions]);
        yield emit(
            6,
            `Point ${index} is predicted as class ${predictions[index]} (true class ${labels[index]}).`,
            -1,
            index,
            [...predictions],
        );
    }

    const correct = predictions.filter((prediction, index) => prediction === labels[index]).length;
    yield emit(
        7,
        `Done: training accuracy ${((correct / Math.max(1, points.length)) * 100).toFixed(1)}% with ${stats.length} quadratic discriminants.`,
        -1,
        -1,
        [...predictions],
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each class gets its own bell-shaped cloud, described by a center and a full covariance matrix. To classify a point, measure how deep it sits inside every cloud, weight by how common each class is, and pick the best fit. Letting each cloud stretch differently turns the boundary between two classes into a curved conic instead of one straight line.",
        invariants: [
            "Every class prior is nonnegative and the priors over present classes sum to one.",
            "Each class covariance is symmetric positive definite after the ridge is added.",
            "The discriminant of a class is its log prior minus half the log determinant minus half the Mahalanobis distance.",
        ],
        correctness:
            "For Gaussian class-conditional densities the posterior log-probability of class c is exactly the discriminant score up to a class-independent constant. Taking the argmax therefore returns the maximum a posteriori class. The sample mean and covariance are the maximum likelihood estimates for each Gaussian, so as the sample grows the estimated rule approaches the Bayes rule.",
        complexityRationale:
            "Computing a class mean and covariance scans its points once, costing O(n * d^2) overall. Inverting each d by d covariance costs O(d^3) per class. Scoring one query against c classes costs O(c * d^2), and storing the parameters costs O(c * d^2).",
        uses: [
            "Medical diagnosis where classes have clearly different spreads",
            "Speaker or sensor-fault recognition from short feature vectors",
            "A strong baseline when classes are roughly Gaussian but not equally noisy",
        ],
        references: [
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, Chapter 4, 2009",
            "Duda, Hart, and Stork, Pattern Classification, 2nd edition, 2000",
        ],
        workedExample:
            "Two classes sit near (1, 1) and (5, 5). Class 0 is tight and vertical, class 1 is wide and horizontal. A query at (3, 1) is far from both centers, but the horizontal spread of class 1 makes it the closer fit in Mahalanobis distance, so QDA predicts class 1 while a nearest-centroid rule would split at the midpoint.",
    },
    id: "quadratic-discriminant-analysis",
    name: "Quadratic Discriminant Analysis",
    category: "ml-ai",
    complexity: { time: "O(n * d^2 + c * d^3)", space: "O(c * d^2)" },
    defaultInput: {
        points: [
            [1.0, 1.1],
            [1.4, 0.8],
            [0.7, 1.6],
            [1.8, 1.4],
            [5.0, 5.2],
            [5.8, 4.7],
            [4.6, 5.7],
            [6.2, 6.0],
        ],
        labels: [0, 0, 0, 0, 1, 1, 1, 1],
        ridge: 0.001,
    },
    visualType: "point",
    run,
    pseudocode: [
        "group the training points by class",
        "estimate each class prior from its share of the data",
        "compute each class mean vector",
        "compute each class covariance matrix and add the ridge",
        "invert each covariance and keep its determinant",
        "for each query point, compute the discriminant score of every class",
        "predict the class with the largest score",
        "done: report the fitted discriminants and training accuracy",
    ],
};

export default module;
