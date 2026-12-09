/**
 * hotelling-t-squared.ts - Hotelling's T-Squared Test
 *
 * Hotelling's T-squared generalizes the one-sample t test to vectors. It
 * compares a sample mean with a hypothesized mean using the inverse sample
 * covariance, then rescales to an F statistic for the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function gammaln(x: number): number {
    const cof = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.001208650973866179, -0.000005395239384953,
    ];
    let y = x;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j += 1) {
        y += 1;
        ser += (cof[j] as number) / y;
    }
    return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
    const maxIter = 200;
    const eps = 3e-12;
    const fpmin = 1e-300;
    let qab = a + b;
    let qap = a + 1;
    let qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < fpmin) d = fpmin;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= maxIter; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < fpmin) d = fpmin;
        c = 1 + aa / c;
        if (Math.abs(c) < fpmin) c = fpmin;
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < fpmin) d = fpmin;
        c = 1 + aa / c;
        if (Math.abs(c) < fpmin) c = fpmin;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < eps) break;
    }
    return h;
}

function betai(a: number, b: number, x: number): number {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}

function fSurvival(f: number, d1: number, d2: number): number {
    if (f <= 0) return 1;
    const x = (d1 * f) / (d1 * f + d2);
    return Math.min(1, Math.max(0, 1 - betai(d1 / 2, d2 / 2, x)));
}

function cleanPoints(value: unknown): number[][] {
    const fallback = [[2, 3], [3, 4], [2, 5], [4, 3], [3, 6], [4, 5]];
    if (!Array.isArray(value) || value.length < 3) return fallback;
    const width = Math.min(4, Math.max(1, Array.isArray(value[0]) ? value[0].length : 1));
    return value.map((row) => {
        const source = Array.isArray(row) ? row : [];
        return Array.from({ length: width }, (_, i) => Number(source[i] ?? 0) || 0);
    });
}

function inverse(matrix: Matrix): Matrix {
    const n = matrix.length;
    const augmented = matrix.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(augmented[row]?.[col] ?? 0) > Math.abs(augmented[pivot]?.[col] ?? 0)) pivot = row;
        }
        if (Math.abs(augmented[pivot]?.[col] ?? 0) < 1e-12) {
            augmented[pivot]![col] = 1e-9;
        }
        [augmented[col], augmented[pivot]] = [augmented[pivot]!, augmented[col]!];
        const scale = augmented[col]?.[col] ?? 1;
        augmented[col] = (augmented[col] ?? []).map((v) => v / scale);
        for (let row = 0; row < n; row += 1) {
            if (row === col) continue;
            const factor = augmented[row]?.[col] ?? 0;
            augmented[row] = (augmented[row] ?? []).map((v, j) => v - factor * (augmented[col]?.[j] ?? 0));
        }
    }
    return augmented.map((row) => row.slice(n));
}

function makeNodes(points: Matrix, mean: number[], mu0: number[], active: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = points.map((point, index) => ({
        id: `point-${index}`,
        type: "node" as const,
        label: `x${index}`,
        value: point.join(", "),
        state: (done ? "sorted" : index === active ? "active" : "comparing") as EntityState,
        x: point[0] ?? 0,
        y: point[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, role: "sample" },
    }));
    entities.push({
        id: "mean",
        type: "node" as const,
        label: "mean",
        value: mean.join(", "),
        state: done ? "sorted" : "highlight",
        x: mean[0] ?? 0,
        y: mean[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { role: "mean" },
    });
    entities.push({
        id: "mu0",
        type: "node" as const,
        label: "mu0",
        value: mu0.join(", "),
        state: done ? "sorted" : "pivot",
        x: mu0[0] ?? 0,
        y: mu0[1] ?? 0,
        width: 0,
        height: 0,
        metadata: { role: "hypothesis" },
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Matrix; mu0?: number[] } | null) ?? {};
    const points = cleanPoints(task.points);
    const n = points.length;
    const p = points[0]?.length ?? 1;
    const mu0 = Array.from({ length: p }, (_, i) => Number(task.mu0?.[i] ?? (i === 0 ? 3 : i === 1 ? 4 : 0)) || 0);
    const mean = Array.from({ length: p }, (_, d) => points.reduce((total, row) => total + (row[d] ?? 0), 0) / n);
    const covSum: Matrix = Array.from({ length: p }, () => new Array<number>(p).fill(0));
    let step = 0;

    const emit = (
        active: number,
        line: number,
        phase: string,
        description: string,
        extra: Record<string, number | string | boolean | Matrix | number[]>,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(points, mean, mu0, active, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                n,
                p,
                points: points.map((row) => [...row]),
                mean: [...mean],
                mu0: [...mu0],
                covSum: covSum.map((row) => [...row]),
                cov: [],
                invCov: [],
                diff: [],
                t2: 0,
                f: 0,
                pValue: 1,
                df1: p,
                df2: n - p,
                phase,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(-1, 0, "mean", `Sample mean is [${mean.map((v) => v.toFixed(3)).join(", ")}] for ${n} points in ${p} dimension(s).`, {});

    for (let index = 0; index < n; index += 1) {
        const point = points[index] ?? [];
        const centered = point.map((value, d) => value - (mean[d] ?? 0));
        yield emit(index, 1, "center", `Center point ${index} on the mean: [${centered.map((v) => v.toFixed(3)).join(", ")}].`, { centered });
        for (let i = 0; i < p; i += 1) {
            for (let j = 0; j < p; j += 1) {
                covSum[i]![j] = (covSum[i]?.[j] ?? 0) + (centered[i] ?? 0) * (centered[j] ?? 0);
            }
        }
        yield emit(index, 2, "covariance", `Add the outer product of point ${index} to the covariance sum.`, { centered });
    }

    const cov = covSum.map((row) => row.map((value) => value / Math.max(1, n - 1)));
    const invCov = inverse(cov);
    yield emit(-1, 3, "invert", `Divide by n minus one and invert the covariance matrix.`, { cov: cov.map((row) => [...row]), invCov: invCov.map((row) => [...row]) });

    const diff = mean.map((value, d) => value - (mu0[d] ?? 0));
    yield emit(-1, 4, "difference", `Difference between the mean and mu0 is [${diff.map((v) => v.toFixed(3)).join(", ")}].`, { cov: cov.map((row) => [...row]), invCov: invCov.map((row) => [...row]), diff: [...diff] });

    let quadratic = 0;
    for (let i = 0; i < p; i += 1) {
        for (let j = 0; j < p; j += 1) quadratic += (diff[i] ?? 0) * (invCov[i]?.[j] ?? 0) * (diff[j] ?? 0);
    }
    const t2 = n * quadratic;
    yield emit(-1, 5, "t-squared", `T-squared = n times the quadratic form = ${t2.toFixed(4)}.`, { cov: cov.map((row) => [...row]), invCov: invCov.map((row) => [...row]), diff: [...diff], t2 });

    const df1 = p;
    const df2 = n - p;
    const f = df2 > 0 ? ((n - p) / (p * (n - 1))) * t2 : 0;
    const pValue = df2 > 0 ? fSurvival(f, df1, df2) : 1;
    yield emit(-1, 6, "p-value", `F statistic ${f.toFixed(4)} on ${df1} and ${df2} degrees of freedom gives p-value ${pValue.toFixed(6)}.`, { cov: cov.map((row) => [...row]), invCov: invCov.map((row) => [...row]), diff: [...diff], t2, f, pValue });

    yield emit(-1, 7, "done", `Done: T-squared ${t2.toFixed(4)}, F ${f.toFixed(4)}, p-value ${pValue.toFixed(6)}.`, { cov: cov.map((row) => [...row]), invCov: invCov.map((row) => [...row]), diff: [...diff], t2, f, pValue }, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A t test asks whether one average differs from a target. For several measurements at once, Hotelling's T-squared asks whether the whole mean vector differs from a target vector, while accounting for how the measurements vary together. The covariance matrix supplies that joint variability.",
        invariants: [
            "The covariance sum is symmetric because each outer product is symmetric.",
            "The quadratic form is nonnegative whenever the inverse covariance is positive definite.",
            "The F statistic is T-squared rescaled by the degrees of freedom.",
        ],
        correctness:
            "The centered rows estimate the scatter around the mean. Dividing by n minus one gives the unbiased sample covariance, and the quadratic form with its inverse is the squared Mahalanobis distance of the mean from mu0, scaled by n. Under the null the mean is multivariate normal, so this quantity follows a scaled F distribution with p and n minus p degrees of freedom, which yields the reported p-value.",
        complexityRationale:
            "Computing the mean is O(n * p), the covariance sum is O(n * p^2), and the matrix inverse is O(p^3). Space is O(p^2) for the covariance and its inverse plus O(n * p) for the data.",
        uses: [
            "Comparing a multivariate sample mean with a reference profile",
            "Quality control on several correlated measurements",
            "A/B tests with multiple correlated outcomes",
        ],
        references: [
            "Hotelling, The Generalization of Student's Ratio, 1931",
            "Anderson, An Introduction to Multivariate Statistical Analysis, 2003",
        ],
        workedExample:
            "With six two-dimensional points and mu0 equal to 3, 4, the mean maybe 3.0, 4.33. The covariance inverse weights the difference vector, and the quadratic form times six gives T-squared, which is then rescaled to F.",
    },
    id: "hotelling-t-squared",
    name: "Hotelling's T-Squared",
    category: "statistics-probability",
    complexity: { time: "O(n * p^2 + p^3)", space: "O(n * p + p^2)" },
    defaultInput: {
        points: [[2, 3], [3, 4], [2, 5], [4, 3], [3, 6], [4, 5]],
        mu0: [3, 4],
    },
    visualType: "point",
    run,
    pseudocode: [
        "compute the sample mean",
        "center each observation on the mean",
        "add the outer product of each centered row to the covariance sum",
        "divide by n minus one and invert the covariance",
        "form the difference between the mean and the hypothesized vector",
        "evaluate the quadratic form for the T-squared statistic",
        "convert to an F statistic and compute its tail probability",
        "done: report T-squared, F, and the p-value",
    ],
};

export default module;
