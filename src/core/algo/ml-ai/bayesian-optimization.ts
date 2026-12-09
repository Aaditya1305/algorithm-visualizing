/**
 * bayesian-optimization.ts - Bayesian Optimization with Expected Improvement
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bayesian optimization searches for the minimizer of an expensive function
 * by fitting a cheap probabilistic surrogate to the points evaluated so far.
 * Here the surrogate is a Gaussian process with an RBF kernel, and the next
 * point is the grid location with the largest expected improvement. The demo
 * minimizes a one-dimensional quadratic so the true optimum is known.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * grid * n^2) for n observations
 *   Space: O(n^2 + grid) for the kernel matrix and the grid scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each evaluated point is a node at (x, objective).
 *   - The best point seen so far is marked as sorted.
 *   - The acquisition candidate is a comparing node at its x position.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const GRID_MIN = 0;
const GRID_MAX = 6;
const GRID_STEP = 0.5;

interface Observation {
    x: number;
    y: number;
}

/** Minimization objective with a known optimum at x = 3. */
function objective(x: number): number {
    return (x - 3) * (x - 3);
}

/** Standard normal probability density. */
function normalPdf(z: number): number {
    return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** Error function via the Abramowitz and Stegun 7.1.26 approximation. */
function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal cumulative distribution. */
function normalCdf(z: number): number {
    return 0.5 * (1 + erf(z / Math.SQRT2));
}

/** RBF covariance between two inputs. */
function rbf(a: number, b: number, lengthScale: number): number {
    const d = a - b;
    return Math.exp(-(d * d) / (2 * lengthScale * lengthScale));
}

/** Solve A x = b with Gauss-Jordan elimination and partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = swap;
        const diag = a[col]?.[col] ?? 1;
        for (let j = col; j <= n; j += 1) {
            const row = a[col] as number[];
            row[j] = (row[j] ?? 0) / diag;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = col; j <= n; j += 1) {
                const target = a[row] as number[];
                target[j] = (target[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Posterior mean and standard deviation of the GP at every grid point. */
function posterior(
    xs: number[],
    ys: number[],
    grid: number[],
    lengthScale: number,
    noise: number,
): { means: number[]; sds: number[] } {
    const n = xs.length;
    const kernel: number[][] = [];
    for (let i = 0; i < n; i += 1) {
        const row: number[] = [];
        for (let j = 0; j < n; j += 1) {
            row.push(rbf(xs[i] ?? 0, xs[j] ?? 0, lengthScale));
        }
        row[i] = (row[i] ?? 0) + noise;
        kernel.push(row);
    }
    const alpha = solve(kernel, ys);
    const means: number[] = [];
    const sds: number[] = [];
    for (const t of grid) {
        const kt = xs.map((x) => rbf(t, x, lengthScale));
        const mean = kt.reduce((acc, k, i) => acc + k * (alpha[i] ?? 0), 0);
        const z = solve(kernel, kt);
        const variance = Math.max(
            1e-12,
            1 - kt.reduce((acc, k, i) => acc + k * (z[i] ?? 0), 0),
        );
        means.push(mean);
        sds.push(Math.sqrt(variance));
    }
    return { means, sds };
}

/** Expected improvement for minimization. */
function expectedImprovement(best: number, mean: number, sd: number): number {
    const improvement = best - mean;
    if (sd <= 1e-12) {
        return Math.max(0, improvement);
    }
    const z = improvement / sd;
    return improvement * normalCdf(z) + sd * normalPdf(z);
}

/** Build observation nodes, the best marker, and an optional candidate. */
function makeEntities(
    observations: Observation[],
    candidate: number | null,
    bestIndex: number,
): VisualEntity[] {
    const entities: VisualEntity[] = observations.map((obs, index) => ({
        id: `obs-${index}`,
        type: "node" as const,
        label: obs.y.toFixed(2),
        value: obs.y,
        state: (index === bestIndex ? "sorted" : "visited") as EntityState,
        x: obs.x,
        y: obs.y,
        width: 0,
        height: 0,
        metadata: { index, x: obs.x, y: obs.y },
    }));
    if (candidate !== null) {
        const y = objective(candidate);
        entities.push({
            id: "candidate",
            type: "node",
            label: "?",
            value: y,
            state: "comparing",
            x: candidate,
            y,
            width: 0,
            height: 0,
            metadata: { x: candidate, y, candidate: true },
        });
    }
    return entities;
}

/** The Bayesian optimization generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { initialX?: number[]; iterations?: number; lengthScale?: number; noise?: number } | null
    ) ?? {};
    const initialX =
        Array.isArray(task.initialX) && task.initialX.length > 0
            ? task.initialX.filter((x): x is number => typeof x === "number" && Number.isFinite(x))
            : [0.5, 5.5];
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.min(20, Math.floor(task.iterations))) : 6;
    const lengthScale = typeof task.lengthScale === "number" && task.lengthScale > 0 ? task.lengthScale : 1;
    const noise = typeof task.noise === "number" && task.noise > 0 ? task.noise : 1e-6;

    const grid: number[] = [];
    for (let x = GRID_MIN; x <= GRID_MAX + 1e-9; x += GRID_STEP) {
        grid.push(Number(x.toFixed(4)));
    }

    const observations: Observation[] = initialX.map((x) => ({ x, y: objective(x) }));
    const bestIndex = (): number =>
        observations.reduce((best, obs, index) => (obs.y < (observations[best]?.y ?? Infinity) ? index : best), 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(observations, null, bestIndex()),
        edges: [],
        description: `Bayesian optimization on a quadratic with ${observations.length} initial points, RBF length scale ${lengthScale}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { iteration: 0, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: observations[bestIndex()]?.y ?? 0 },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const xs = observations.map((obs) => obs.x);
        const ys = observations.map((obs) => obs.y);
        const best = Math.min(...ys);
        const { means, sds } = posterior(xs, ys, grid, lengthScale, noise);

        yield {
            stepNumber: step,
            entities: makeEntities(observations, null, bestIndex()),
            edges: [],
            description: `Iteration ${iteration}: update the surrogate from ${observations.length} observations.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: best },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(observations, null, bestIndex()),
            edges: [],
            description: `Iteration ${iteration}: fit the Gaussian process posterior at ${grid.length} grid points.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: best, posteriorAtBest: means[bestIndex()] ?? 0 },
        };
        step += 1;

        const acquisition = means.map((mean, index) => expectedImprovement(best, mean, sds[index] ?? 0));
        yield {
            stepNumber: step,
            entities: makeEntities(observations, null, bestIndex()),
            edges: [],
            description: `Compute expected improvement from the posterior mean and standard deviation on the grid.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: best, maxImprovement: Math.max(...acquisition) },
        };
        step += 1;

        let candidateIndex = 0;
        for (let index = 1; index < grid.length; index += 1) {
            if ((acquisition[index] ?? 0) > (acquisition[candidateIndex] ?? 0) + 1e-12) {
                candidateIndex = index;
            }
        }
        const candidateX = grid[candidateIndex] ?? 0;
        yield {
            stepNumber: step,
            entities: makeEntities(observations, candidateX, bestIndex()),
            edges: [],
            description: `Select x = ${candidateX.toFixed(2)} with expected improvement ${(acquisition[candidateIndex] ?? 0).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: best, candidateX, acquisition: acquisition[candidateIndex] ?? 0 },
        };
        step += 1;

        observations.push({ x: candidateX, y: objective(candidateX) });
        yield {
            stepNumber: step,
            entities: makeEntities(observations, null, bestIndex()),
            edges: [],
            description: `Evaluate the objective at x = ${candidateX.toFixed(2)}: f = ${objective(candidateX).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: Math.min(...observations.map((obs) => obs.y)), candidateX },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeEntities(observations, null, bestIndex()),
            edges: [],
            description: `Best value so far is ${(observations[bestIndex()]?.y ?? 0).toFixed(4)} at x = ${(observations[bestIndex()]?.x ?? 0).toFixed(2)}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { iteration, observed: observations.length, bestX: observations[bestIndex()]?.x ?? 0, bestY: observations[bestIndex()]?.y ?? 0 },
        };
        step += 1;
    }

    const best = observations[bestIndex()] ?? { x: 0, y: 0 };
    yield {
        stepNumber: step,
        entities: makeEntities(observations, null, bestIndex()),
        edges: [],
        description: `Done after ${iterations} iterations: best x = ${best.x.toFixed(3)}, best value ${best.y.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { iteration: iterations, observed: observations.length, bestX: best.x, bestY: best.y, done: true },
    };
}

/** The Bayesian optimization module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Evaluating an expensive function is the bottleneck, so each evaluation should be chosen using everything learned so far. A Gaussian process turns the observed points into a mean prediction with an uncertainty band. Expected improvement scores each candidate by how much better than the incumbent it is likely to be, rewarding both promising means and large uncertainty, and the best score is evaluated next.",
        invariants: [
            "The surrogate interpolates every observed point up to the small noise term.",
            "The acquisition is nonnegative and vanishes far from the incumbent when uncertainty is small.",
            "The incumbent is the smallest objective value among all evaluated points.",
        ],
        correctness:
            "The Gaussian process posterior is the exact conditional distribution of a zero-mean GP given the observations, so its mean and variance summarize all second-order information available. Expected improvement is the analytic expectation of max(0, best - f(x)) over that posterior, so selecting its maximizer greedily maximizes the expected one-step decrease. On a quadratic the sequence concentrates evaluations around the true minimizer and the incumbent converges to the optimum.",
        complexityRationale:
            "Fitting the posterior requires solving an n by n linear system once per iteration, and scoring G grid points reuses that factorization, giving O(n^2 + G n^2) work. The kernel matrix dominates storage at O(n^2), with O(G) for the acquisition scores.",
        uses: [
            "Tuning hyperparameters of expensive machine-learning models",
            "Design optimization where each experiment is costly",
            "Simulation-based calibration with few evaluations",
        ],
        references: [
            "Mockus, On Bayesian Methods for Seeking the Extremum, 1975",
            "Jones, Schonlau, and Welch, Efficient Global Optimization of Expensive Black-Box Functions, Journal of Global Optimization, 1998",
            "Rasmussen and Williams, Gaussian Processes for Machine Learning, MIT Press, 2006",
        ],
        workedExample:
            "Starting from f(0.5) = 6.25 and f(5.5) = 6.25, the posterior has high uncertainty near x = 3 between the two points. Expected improvement peaks there, so x = 3 is evaluated early, giving f(3) = 0 and finishing the search on the quadratic.",
    },
    id: "bayesian-optimization",
    name: "Bayesian Optimization",
    category: "ml-ai",
    complexity: { time: "O(iterations * grid * n^2)", space: "O(n^2 + grid)" },
    defaultInput: { initialX: [0.5, 5.5], iterations: 6, lengthScale: 1, noise: 1e-6 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the objective, bounds, and a few observed points",
        "for each iteration",
        "fit a Gaussian process posterior to the observations",
        "compute the expected improvement on a dense grid",
        "select the grid point with the largest expected improvement",
        "evaluate the objective there and add it to the observations",
        "track the best value seen so far",
        "done: return the best observed point and value",
    ],
};

export default module;
