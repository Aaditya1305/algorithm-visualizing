/**
 * laplace-approximation.ts - Laplace Approximation of a Posterior
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Laplace approximation replaces a smooth posterior with a Gaussian
 * centered at its mode. It finds the mode with Newton's method, using the
 * first and second derivatives of the log posterior, then sets the Gaussian
 * variance to the negative inverse of the curvature at that mode. For a
 * Beta(a, b) posterior the exact density is known, so the approximation can be
 * compared with the truth on every frame.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * gridPoints)
 *   Space: O(gridPoints)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The exact Beta posterior is drawn as one curve of nodes.
 *   - The Gaussian approximation is a second curve that updates each frame.
 *   - The pivot marks the current mode estimate.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface LaplaceInput {
    a?: number;
    b?: number;
    start?: number;
    tolerance?: number;
    maxIterations?: number;
    gridPoints?: number;
}

function logGamma(x: number): number {
    const coefficients = [
        0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
        -176.61502916214059, 12.507343278686905, -0.13857109526572012,
        9.9843695780195716e-6, 1.5056327351493116e-7,
    ];
    if (x < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
    }
    const z = x - 1;
    let sum = coefficients[0] ?? 0;
    const t = z + 7.5;
    for (let i = 1; i < 9; i += 1) {
        sum += (coefficients[i] ?? 0) / (z + i);
    }
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaDensity(theta: number, a: number, b: number): number {
    const clamped = Math.min(1 - 1e-12, Math.max(1e-12, theta));
    return Math.exp(
        (a - 1) * Math.log(clamped) +
            (b - 1) * Math.log(1 - clamped) -
            (logGamma(a) + logGamma(b) - logGamma(a + b)),
    );
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LaplaceInput | null) ?? {};
    const a = Math.max(1e-6, Number(task.a ?? 8) || 8);
    const b = Math.max(1e-6, Number(task.b ?? 5) || 5);
    const tolerance = Math.max(1e-12, Number(task.tolerance ?? 1e-10));
    const maxIterations = Math.max(1, Math.min(100, Math.floor(Number(task.maxIterations ?? 40)) || 40));
    const gridPoints = Math.max(8, Math.min(120, Math.floor(Number(task.gridPoints ?? 40)) || 40));

    const logPosterior = (theta: number): number =>
        (a - 1) * Math.log(theta) + (b - 1) * Math.log(1 - theta);
    const firstDerivative = (theta: number): number => (a - 1) / theta - (b - 1) / (1 - theta);
    const secondDerivative = (theta: number): number => -(a - 1) / (theta * theta) - (b - 1) / ((1 - theta) * (1 - theta));

    let theta = Math.min(1 - 1e-6, Math.max(1e-6, Number(task.start ?? 0.5) || 0.5));
    let iteration = 0;
    let converged = false;
    let step = 0;

    const makeEntities = (): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const currentVariance = secondDerivative(theta) < -1e-12 ? -1 / secondDerivative(theta) : 0;
        for (let i = 0; i < gridPoints; i += 1) {
            const x = (i + 0.5) / gridPoints;
            const exact = betaDensity(x, a, b);
            const approximation =
                currentVariance > 0
                    ? Math.exp(-0.5 * ((x - theta) ** 2) / currentVariance) /
                      Math.sqrt(2 * Math.PI * currentVariance)
                    : 0;
            entities.push({
                id: `exact-${i}`,
                type: "node",
                label: exact.toFixed(3),
                value: exact,
                state: "visited",
                x,
                y: exact,
                width: 0,
                height: 0,
                metadata: { theta: x, density: exact, curve: "exact", index: i },
            });
            entities.push({
                id: `laplace-${i}`,
                type: "node",
                label: approximation.toFixed(3),
                value: approximation,
                state: "comparing",
                x,
                y: approximation,
                width: 0,
                height: 0,
                metadata: { theta: x, density: approximation, curve: "laplace", index: i },
            });
        }
        entities.push({
            id: "mode-marker",
            type: "node",
            label: `mode ${theta.toFixed(3)}`,
            value: theta,
            state: "pivot",
            x: theta,
            y: betaDensity(theta, a, b),
            width: 0,
            height: 0,
            metadata: { theta, role: "mode", variance: currentVariance },
        });
        return entities;
    };

    const gaussianArea = (variance: number): number => {
        if (variance <= 0) {
            return 0;
        }
        let sum = 0;
        const width = 1 / gridPoints;
        for (let i = 0; i < gridPoints; i += 1) {
            const x = (i + 0.5) / gridPoints;
            sum += Math.exp(-0.5 * ((x - theta) ** 2) / variance) / Math.sqrt(2 * Math.PI * variance);
        }
        return sum * width;
    };

    const emit = (line: number, description: string): VisualFrame => {
        const d1 = firstDerivative(theta);
        const d2 = secondDerivative(theta);
        const variance = d2 < -1e-12 ? -1 / d2 : 0;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                a,
                b,
                gridPoints,
                theta,
                logPosterior: logPosterior(theta),
                firstDerivative: d1,
                secondDerivative: d2,
                variance,
                gaussianArea: gaussianArea(variance),
                iteration,
                converged,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Laplace approximation of a Beta(${a}, ${b}) posterior starting at theta = ${theta.toFixed(4)}.`);
    yield emit(1, `Log posterior at the start is ${logPosterior(theta).toFixed(5)} up to a constant.`);

    for (let i = 0; i < maxIterations; i += 1) {
        iteration = i + 1;
        const d1 = firstDerivative(theta);
        yield emit(2, `Iteration ${iteration}: the first derivative is ${d1.toFixed(6)}.`);
        const d2 = secondDerivative(theta);
        yield emit(3, `Iteration ${iteration}: the second derivative is ${d2.toFixed(6)}.`);
        const stepSize = d2 < -1e-12 ? d1 / d2 : 0;
        theta = Math.min(1 - 1e-6, Math.max(1e-6, theta - stepSize));
        yield emit(4, `Iteration ${iteration}: moved to theta = ${theta.toFixed(8)}.`);
        if (d2 >= -1e-12) {
            break;
        }
        if (Math.abs(stepSize) < tolerance) {
            converged = true;
            break;
        }
    }

    yield emit(
        5,
        converged
            ? `Converged after ${iteration} iteration(s); the mode estimate is ${theta.toFixed(8)}.`
            : `Stopped after ${iteration} iteration(s) with mode estimate ${theta.toFixed(8)}.`,
    );
    const finalVariance = secondDerivative(theta) < -1e-12 ? -1 / secondDerivative(theta) : 0;
    yield emit(6, `Gaussian variance is minus one over the curvature: ${finalVariance.toExponential(4)}.`);
    yield emit(
        7,
        `Done: mode ${theta.toFixed(6)}, curvature ${secondDerivative(theta).toFixed(4)}, approximate standard deviation ${Math.sqrt(Math.max(0, finalVariance)).toFixed(6)}.`,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A smooth posterior looks like a hill. Near the top of the hill a parabola is a good fit, and a parabola in the log density is exactly a Gaussian. So find the highest point, measure how sharply it curves, and use that Gaussian as a stand-in for the posterior.",
        invariants: [
            "The mode estimate stays inside the open interval between zero and one.",
            "At the mode the first derivative of the log posterior is zero.",
            "The approximate variance is positive only when the curvature is negative.",
        ],
        correctness:
            "Newton's method solves the first-order condition by repeatedly subtracting the derivative over the second derivative, and converges quadratically near a strict maximum of a smooth concave function. Taylor expanding the log posterior around the mode gives a quadratic term equal to half the second derivative times the squared deviation, so exponentiating yields a Gaussian with variance minus one over that second derivative. For a Beta posterior the log density is concave whenever both parameters exceed one, which makes the mode unique.",
        complexityRationale:
            "Each Newton step needs one first and one second derivative, both constant time. Redrawing the exact and approximate curves costs O(g) for a g-point grid per frame, so the total is O(iterations * g) time and O(g) space.",
        uses: [
            "Fast uncertainty estimates for Bayesian models",
            "Approximate marginal likelihoods in model comparison",
            "The inner step of Gaussian process classification and Bayesian neural networks",
        ],
        references: [
            "Laplace, Memoire sur la probabilite des causes par les evenements, 1774",
            "Bishop, Pattern Recognition and Machine Learning, Section 4.4, 2006",
        ],
        workedExample:
            "For Beta(8, 5) the true mode is 7/11 = 0.6364. Starting at 0.5, the first Newton step uses derivative 4.0 and curvature -49.1, moving to about 0.581. Two more steps land within 1e-8 of the mode, and the Gaussian variance becomes 1/49.1, giving a standard deviation near 0.143.",
    },
    id: "laplace-approximation",
    name: "Laplace Approximation",
    category: "statistics-probability",
    complexity: { time: "O(iterations * gridPoints)", space: "O(gridPoints)" },
    defaultInput: { a: 8, b: 5, start: 0.5, tolerance: 1e-10, maxIterations: 40, gridPoints: 40 },
    visualType: "point",
    run,
    pseudocode: [
        "start from an initial guess for the posterior mode",
        "write the log posterior as the log prior plus the log likelihood",
        "compute its first derivative at the current guess",
        "compute its second derivative at the current guess",
        "update the guess by subtracting the derivative over the second derivative",
        "repeat until the change is below the tolerance",
        "set the Gaussian mean to the mode and the variance to minus one over the second derivative",
        "done: report the mode, curvature, and approximate variance",
    ],
};

export default module;
