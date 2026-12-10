/**
 * relevance-vector-machine.ts - Relevance Vector Machine (RVM) Regression
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The RVM is a sparse Bayesian linear model. Every weight gets its own
 * Gaussian prior with precision alpha_i, and the evidence is maximized over
 * those precisions. A weight whose precision grows without bound collapses to
 * zero and its basis function is pruned, so the final model keeps only a few
 * relevance vectors even when many features are available.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * M^3) for M basis functions
 *   Space: O(M^2) for the posterior covariance
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per basis function.
 *   - Columns show the posterior weight, its precision, and its relevance
 *     factor gamma.
 *   - Rows with a precision above the pruning threshold are dimmed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RvmInput {
    samples?: number[][];
    targets?: number[];
    maxIterations?: number;
    tolerance?: number;
}

/** Gauss-Jordan inverse with partial pivoting. */
function invert(matrix: number[][]): number[][] {
    const n = matrix.length;
    const work = matrix.map((row, i) => [
        ...row,
        ...Array.from({ length: n }, (_value, j) => (i === j ? 1 : 0)),
    ]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(work[row]![col] ?? 0) > Math.abs(work[pivot]![col] ?? 0)) {
                pivot = row;
            }
        }
        const pivotValue = work[pivot]![col] ?? 0;
        if (Math.abs(pivotValue) < 1e-15) {
            continue;
        }
        [work[col], work[pivot]] = [work[pivot]!, work[col]!];
        for (let j = 0; j < 2 * n; j += 1) {
            work[col]![j] = (work[col]![j] ?? 0) / pivotValue;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = work[row]![col] ?? 0;
            if (factor !== 0) {
                for (let j = 0; j < 2 * n; j += 1) {
                    work[row]![j] = (work[row]![j] ?? 0) - factor * (work[col]![j] ?? 0);
                }
            }
        }
    }
    return work.map((row) => row.slice(n));
}

function defaultSamples(): number[][] {
    return [
        [0.0, 0.2, -0.4],
        [0.5, -0.3, 0.1],
        [1.0, 0.4, 0.2],
        [1.5, -0.1, -0.3],
        [2.0, 0.3, 0.4],
        [2.5, -0.4, -0.1],
        [3.0, 0.1, 0.3],
        [3.5, -0.2, -0.4],
        [4.0, 0.4, 0.1],
        [4.5, -0.3, 0.2],
        [5.0, 0.2, -0.2],
        [5.5, -0.1, 0.4],
    ];
}

function makeCells(
    mu: number[],
    alpha: number[],
    gamma: number[],
    currentRow: number,
    pruneThreshold: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < mu.length; i += 1) {
        const pruned = (alpha[i] ?? 0) >= pruneThreshold;
        const columns: Array<{ label: string; value: number | string; role: string }> = [
            { label: i === 0 ? `bias ${(mu[i] ?? 0).toFixed(3)}` : `w${i} ${(mu[i] ?? 0).toFixed(3)}`, value: mu[i] ?? 0, role: "weight" },
            { label: pruned ? "pruned" : (alpha[i] ?? 0).toExponential(2), value: pruned ? "pruned" : alpha[i] ?? 0, role: "precision" },
            { label: (gamma[i] ?? 0).toFixed(3), value: gamma[i] ?? 0, role: "gamma" },
        ];
        columns.forEach((column, col) => {
            let state: EntityState = pruned ? "unvisited" : "visited";
            if (i === currentRow) {
                state = pruned ? "error" : "comparing";
            }
            entities.push({
                id: `rvm-${i}-${col}`,
                type: "cell",
                label: column.label,
                value: column.value,
                state,
                x: col,
                y: i,
                width: 0,
                height: 0,
                metadata: {
                    row: i,
                    col,
                    role: column.role,
                    basis: i === 0 ? "intercept" : `feature ${i - 1}`,
                    pruned,
                    alpha: alpha[i] ?? 0,
                },
            });
        });
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RvmInput | null) ?? {};
    const rawSamples = Array.isArray(task.samples) && task.samples.length > 0 ? task.samples : defaultSamples();
    const samples = rawSamples.map((row) => (Array.isArray(row) ? row.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)) : []));
    const featureCount = Math.max(...samples.map((row) => row.length));
    const n = samples.length;
    const rawTargets = Array.isArray(task.targets) && task.targets.length >= n ? task.targets : samples.map((row) => 2 + 3 * (row[0] ?? 0));
    const targets = rawTargets.slice(0, n).map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0));
    const maxIterations = Math.max(1, Math.min(100, Math.floor(Number(task.maxIterations ?? 30)) || 30));
    const tolerance = Math.max(1e-10, Number(task.tolerance ?? 1e-5));

    const m = featureCount + 1;
    const phi: number[][] = samples.map((row) => {
        const basis = [1];
        for (let j = 0; j < featureCount; j += 1) {
            basis.push(row[j] ?? 0);
        }
        return basis;
    });

    const meanTarget = targets.reduce((sum, value) => sum + value, 0) / n;
    const targetVariance = targets.reduce((sum, value) => sum + (value - meanTarget) ** 2, 0) / Math.max(1, n);
    let alpha = new Array<number>(m).fill(1);
    let beta = targetVariance > 1e-12 ? 1 / targetVariance : 1;
    let mu = new Array<number>(m).fill(0);
    let gamma = new Array<number>(m).fill(1);

    const pruneThreshold = 1e12;
    let step = 0;
    const emit = (
        line: number,
        description: string,
        currentRow: number,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const shownAlpha = (extra["alpha"] as number[] | undefined) ?? alpha;
        const shownMu = (extra["mu"] as number[] | undefined) ?? mu;
        const shownGamma = (extra["gamma"] as number[] | undefined) ?? gamma;
        const shownBeta = Number(extra["beta"] ?? beta);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(shownMu, shownAlpha, shownGamma, currentRow, pruneThreshold),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows: m,
                cols: 3,
                samples: n,
                bases: m,
                iteration: Number(extra["iteration"] ?? 0),
                alpha: [...shownAlpha],
                mu: [...shownMu],
                gamma: [...shownGamma],
                beta: shownBeta,
                noiseVariance: 1 / shownBeta,
                active: shownAlpha.filter((value) => value < pruneThreshold).length,
                pruned: m - shownAlpha.filter((value) => value < pruneThreshold).length,
                converged: Boolean(extra["converged"] ?? false),
                residual: Number(extra["residual"] ?? 0),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `RVM regression with ${n} samples and ${m} basis functions (intercept plus ${featureCount} features).`, -1);
    yield emit(1, `Initialize every weight precision to 1; the noise precision starts at ${beta.toFixed(4)} from the target variance.`, -1);

    let converged = false;
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        if (iteration === 1) {
            yield emit(2, "Repeat the evidence updates until the precisions stop changing.", -1, { iteration });
        }

        const gram: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
        for (let i = 0; i < m; i += 1) {
            for (let j = 0; j < m; j += 1) {
                let sum = 0;
                for (let k = 0; k < n; k += 1) {
                    sum += (phi[k]![i] ?? 0) * (phi[k]![j] ?? 0);
                }
                gram[i]![j] = beta * sum;
            }
            gram[i]![i] = (gram[i]![i] ?? 0) + (alpha[i] ?? 0);
        }
        const sigma = invert(gram);

        const phiTy = new Array<number>(m).fill(0);
        for (let i = 0; i < m; i += 1) {
            let sum = 0;
            for (let k = 0; k < n; k += 1) {
                sum += (phi[k]![i] ?? 0) * (targets[k] ?? 0);
            }
            phiTy[i] = sum;
        }
        const muNext = new Array<number>(m).fill(0);
        for (let i = 0; i < m; i += 1) {
            let sum = 0;
            for (let j = 0; j < m; j += 1) {
                sum += (sigma[i]![j] ?? 0) * (phiTy[j] ?? 0);
            }
            muNext[i] = beta * sum;
        }

        const gammaNext = alpha.map((value, i) => 1 - value * (sigma[i]![i] ?? 0));
        const alphaNext = gammaNext.map((value, i) => {
            const meanSquare = (muNext[i] ?? 0) ** 2;
            const updated = meanSquare > 1e-12 ? value / meanSquare : pruneThreshold;
            return Math.min(pruneThreshold, Math.max(1e-10, updated));
        });

        const residualVector = targets.map((target, k) => {
            let prediction = 0;
            for (let i = 0; i < m; i += 1) {
                prediction += (phi[k]![i] ?? 0) * (muNext[i] ?? 0);
            }
            return target - prediction;
        });
        const residual = residualVector.reduce((sum, value) => sum + value * value, 0);
        const gammaSum = gammaNext.reduce((sum, value) => sum + value, 0);
        const betaNext = Math.min(
            1e6,
            Math.max(1e-6, (n - gammaSum) / Math.max(residual, 1e-12)),
        );

        yield emit(3, `Iteration ${iteration}: posterior covariance and mean from the current precisions.`, -1, { iteration, residual, mu: muNext });
        yield emit(4, `Relevance factors gamma range from ${Math.min(...gammaNext).toFixed(4)} to ${Math.max(...gammaNext).toFixed(4)}.`, -1, { iteration, residual, gamma: gammaNext });
        const prunedNow = alphaNext.filter((value) => value >= pruneThreshold).length;
        yield emit(5, `Updated precisions; ${prunedNow} of ${m} basis functions are now pruned.`, -1, { iteration, residual, alpha: alphaNext });
        yield emit(6, `Noise precision updated to ${betaNext.toFixed(4)} from the residual sum of squares ${residual.toExponential(3)}.`, -1, { iteration, residual, beta: betaNext });

        let maxChange = 0;
        for (let i = 0; i < m; i += 1) {
            const before = Math.log(Math.max(1e-10, alpha[i] ?? 1));
            const after = Math.log(Math.max(1e-10, alphaNext[i] ?? 1));
            maxChange = Math.max(maxChange, Math.abs(after - before));
        }
        maxChange = Math.max(maxChange, Math.abs(Math.log(betaNext) - Math.log(beta)));

        alpha = alphaNext;
        beta = betaNext;
        mu = muNext;
        gamma = gammaNext;

        if (maxChange < tolerance) {
            converged = true;
            break;
        }
    }

    const activeWeights = mu.filter((_value, i) => (alpha[i] ?? 0) < pruneThreshold);
    yield emit(
        7,
        converged
            ? `Done: converged with ${activeWeights.length} relevance vectors and noise variance ${(1 / beta).toExponential(3)}.`
            : `Done: reached the iteration limit with ${activeWeights.length} relevance vectors and noise variance ${(1 / beta).toExponential(3)}.`,
        -1,
        { iteration: maxIterations, converged },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Give every weight its own adjustable prior width. If a feature is useless, the evidence drives its prior width to zero, which pins the weight at zero and removes the feature. What remains is a small set of relevant basis functions, each with a calibrated posterior.",
        invariants: [
            "Each weight precision is positive and its prior is zero-mean Gaussian.",
            "The relevance factor gamma_i lies between zero and one.",
            "A basis function is pruned only when its precision exceeds the large threshold, which forces its weight toward zero.",
            "The posterior covariance is symmetric positive definite.",
        ],
        correctness:
            "For fixed precisions the posterior over weights is Gaussian with covariance (beta Phi^T Phi + diag(alpha))^-1 and mean beta Sigma Phi^T y. The evidence is maximized by the fixed-point updates alpha_i = gamma_i / mu_i^2 with gamma_i = 1 - alpha_i Sigma_ii, and beta = (N - sum gamma) / residual^2. Iterating these updates monotonically improves the evidence until a fixed point, where pruned features have vanishing weight and the surviving set is the sparse relevance set.",
        complexityRationale:
            "Each iteration forms an M by M matrix and inverts it, costing O(M^3) time and O(M^2) space for M basis functions. The number of iterations is typically small and is capped by the input limit.",
        uses: [
            "Sparse nonlinear regression with kernel bases",
            "Sensor and gene selection where many features are irrelevant",
            "Probabilistic classification with calibrated uncertainty",
        ],
        references: [
            "Tipping, Sparse Bayesian Learning and the Relevance Vector Machine, JMLR 2001",
            "Bishop, Pattern Recognition and Machine Learning, Chapter 7, 2006",
        ],
        workedExample:
            "With twelve samples of y = 2 + 3x and two unrelated noise columns, the evidence keeps the intercept and the x column while driving the two noise precisions past the threshold. Their weights become exactly zero, leaving three basis functions instead of four.",
    },
    id: "relevance-vector-machine",
    name: "Relevance Vector Machine",
    category: "ml-ai",
    complexity: { time: "O(iterations * M^3)", space: "O(M^2)" },
    defaultInput: {
        samples: defaultSamples(),
        targets: [2, 3.5, 5, 6.5, 8, 9.5, 11, 12.5, 14, 15.5, 17, 18.5],
        maxIterations: 30,
        tolerance: 1e-5,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the design matrix with an intercept column",
        "initialize weight precisions to one and the noise precision from the target variance",
        "repeat until the precisions stop changing",
        "compute the posterior covariance and mean",
        "compute each relevance factor from the diagonal covariance",
        "update each precision and prune those above a large threshold",
        "update the noise precision from the residual",
        "done: report the surviving weights and the predictive error",
    ],
};

export default module;
