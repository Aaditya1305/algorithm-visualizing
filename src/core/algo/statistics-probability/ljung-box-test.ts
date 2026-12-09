/**
 * ljung-box-test.ts - Ljung-Box Portmanteau Test for Autocorrelation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Ljung-Box test checks whether the first h autocorrelations of a time
 * series are jointly zero, which is the usual white-noise null hypothesis for
 * residuals of a fitted model. It forms the statistic
 *
 *     Q = n (n + 2) * sum over k = 1..h of rho[k]^2 / (n - k)
 *
 * where rho[k] is the sample autocorrelation at lag k. Under the null Q is
 * approximately chi-square distributed with h degrees of freedom, so a small
 * upper-tail probability is evidence of remaining structure.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n h) to evaluate h autocorrelations over n observations
 *   Space: O(h) for the lag table (frames hold the visible history)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One column per lag holding its autocorrelation, its term in Q, and the
 *     running total.
 *   - The current lag is yellow, finished lags are green.
 *   - The final frame reports Q, the degrees of freedom, and the p-value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Natural log of the gamma function via the Lanczos approximation. */
function gammaLn(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091,
        -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let series = 1.000000000190015;
    let tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    for (let j = 0; j < coefficients.length; j += 1) {
        series += (coefficients[j] as number) / (x + j + 1);
    }
    return -tmp + Math.log((2.5066282746310005 * series) / x);
}

/** Regularized lower incomplete gamma P(a, x) by its power series. */
function gammaSeries(a: number, x: number): number {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 0; n < 300; n += 1) {
        ap += 1;
        del *= x / ap;
        sum += del;
        if (Math.abs(del) < Math.abs(sum) * 1e-14) {
            break;
        }
    }
    return sum * Math.exp(-x + a * Math.log(x) - gammaLn(a));
}

/** Regularized upper incomplete gamma Q(a, x) by the Lentz continued fraction. */
function gammaContinued(a: number, x: number): number {
    const tiny = 1e-300;
    let b = x + 1 - a;
    let c = 1 / tiny;
    let d = 1 / b;
    let h = d;
    for (let i = 1; i <= 300; i += 1) {
        const an = -i * (i - a);
        b += 2;
        d = an * d + b;
        if (Math.abs(d) < tiny) d = tiny;
        c = b + an / c;
        if (Math.abs(c) < tiny) c = tiny;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < 1e-14) {
            break;
        }
    }
    return Math.exp(-x + a * Math.log(x) - gammaLn(a)) * h;
}

/** Upper tail of the chi-square distribution with df degrees of freedom. */
export function chiSquareUpperTail(statistic: number, df: number): number {
    if (df <= 0 || statistic <= 0) return 1;
    const a = df / 2;
    const x = statistic / 2;
    if (Number.isNaN(a) || Number.isNaN(x)) return 1;
    return x < a + 1 ? 1 - gammaSeries(a, x) : gammaContinued(a, x);
}

/** Sample autocorrelation of a centered series at the given lag. */
export function autocorrelation(centered: number[], lag: number): number {
    const denominator = centered.reduce((acc, value) => acc + value * value, 0);
    if (denominator <= 0) return 0;
    let numerator = 0;
    for (let t = lag; t < centered.length; t += 1) {
        numerator += (centered[t] as number) * (centered[t - lag] as number);
    }
    return numerator / denominator;
}

/** Build the lag table: autocorrelation, its Q term, and the running total. */
function makeCells(
    rhos: Array<number | null>,
    terms: Array<number | null>,
    totals: Array<number | null>,
    current: number,
    done: boolean,
): VisualEntity[] {
    const rows = ["rho", "term", "Q"];
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < rhos.length; col += 1) {
            const source = row === 0 ? rhos : row === 1 ? terms : totals;
            const shown = done || col <= current;
            const value = source[col];
            let state: EntityState = "idle";
            if (shown) state = col === current && !done ? "comparing" : "sorted";
            const label = shown && value !== null && value !== undefined
                ? `${rows[row]} ${(value as number).toFixed(4)}`
                : `${rows[row]} ?`;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: shown && typeof value === "number" ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, lag: col + 1 },
            });
        }
    }
    return entities;
}

/** The Ljung-Box generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { series?: number[]; lags?: number } | null) ?? {};
    const series = Array.isArray(task.series) && task.series.length >= 4
        ? task.series.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        : [3, 4, 2, 5, 3, 6, 4, 5, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6, 4, 5, 6, 7, 5, 6];
    const n = series.length;
    const requested = typeof task.lags === "number" ? Math.floor(task.lags) : 6;
    const h = Math.max(1, Math.min(requested, Math.max(1, n - 2)));
    const mean = series.reduce((acc, value) => acc + value, 0) / n;
    const centered = series.map((value) => value - mean);

    const rhos: Array<number | null> = new Array(h).fill(null);
    const terms: Array<number | null> = new Array(h).fill(null);
    const totals: Array<number | null> = new Array(h).fill(null);
    let q = 0;

    yield {
        stepNumber: 0,
        entities: makeCells(rhos, terms, totals, -1, false),
        edges: [],
        description: `Ljung-Box test over ${n} observations with ${h} lags.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, lags: h, mean, series: [...series], q: 0 },
    };
    let step = 1;

    yield {
        stepNumber: step,
        entities: makeCells(rhos, terms, totals, -1, false),
        edges: [],
        description: `Centered the series by subtracting the mean ${mean.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n, lags: h, mean, centered: [...centered], q: 0 },
    };
    step += 1;

    for (let k = 1; k <= h; k += 1) {
        const rho = autocorrelation(centered, k);
        rhos[k - 1] = rho;
        yield {
            stepNumber: step,
            entities: makeCells(rhos, terms, totals, k - 1, false),
            edges: [],
            description: `Lag ${k}: autocorrelation ${rho.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, lags: h, lag: k, rho, q },
        };
        step += 1;

        const term = (n * (n + 2) * rho * rho) / (n - k);
        q += term;
        terms[k - 1] = term;
        totals[k - 1] = q;
        yield {
            stepNumber: step,
            entities: makeCells(rhos, terms, totals, k - 1, false),
            edges: [],
            description: `Lag ${k}: term ${term.toFixed(5)}, running Q = ${q.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, lags: h, lag: k, rho, term, q },
        };
        step += 1;
    }

    const pValue = chiSquareUpperTail(q, h);
    yield {
        stepNumber: step,
        entities: makeCells(rhos, terms, totals, h - 1, true),
        edges: [],
        description: `Degrees of freedom ${h}; chi-square upper tail at Q = ${q.toFixed(5)} is p = ${pValue.toFixed(5)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, lags: h, q, df: h, pValue },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rhos, terms, totals, h - 1, true),
        edges: [],
        description: `Done: Q = ${q.toFixed(5)}, df = ${h}, p = ${pValue.toFixed(5)}${pValue < 0.05 ? " (reject white noise at 5 percent)" : " (no rejection at 5 percent)"}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, lags: h, q, df: h, pValue, rho: rhos.map((r) => r ?? 0) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a series is pure white noise, its values are uncorrelated at every lag. The Ljung-Box statistic aggregates the squared sample autocorrelations, weighting shorter lags more heavily because their estimates are more reliable with fewer overlapping pairs. A large aggregate means several lags carry structure that white noise would not produce, which points to a misspecified model or leftover seasonality.",
        invariants: [
            "Each autocorrelation is bounded between minus one and one.",
            "Every term in Q is nonnegative, so Q never decreases as lags are added.",
            "The degrees of freedom equal the number of lags tested under the null.",
        ],
        correctness:
            "The autocorrelation at lag k is the lagged cross product of the centered series divided by its total sum of squares, which is the standard estimator. The Ljung-Box refinement multiplies the sum of rho[k]^2/(n-k) by n(n+2) to better match the chi-square null distribution for finite samples. Under white noise the scaled sum converges to a chi-square variable with h degrees of freedom, so the upper tail of that distribution is the p-value.",
        complexityRationale:
            "Each lag scans the series once, so h lags cost O(n h) time. Only the h entries of the lag table are retained, giving O(h) working space.",
        uses: [
            "Checking residuals of ARIMA and regression models for leftover autocorrelation",
            "Validating that a simulation produces white-noise innovations",
            "Diagnosing seasonality in time-series pipelines",
        ],
        references: [
            "G. M. Ljung and G. E. P. Box, On a Measure of Lack of Fit in Time Series Models, Biometrika, 1978",
            "Box and Pierce, Distribution of Residual Autocorrelations in Autoregressive-Integrated Moving Average Time Series Models, JASA, 1970",
            "W. H. Press et al., Numerical Recipes, Chapter 6 on incomplete gamma functions",
        ],
        workedExample:
            "For a series of length 24 whose first two autocorrelations are 0.5 and 0.3, the terms are 24*26*0.25/23 = 6.78 and 24*26*0.09/22 = 2.55, giving Q about 9.33 on 2 degrees of freedom. The upper-tail probability is about 0.009, so white noise is rejected.",
    },
    id: "ljung-box-test",
    name: "Ljung-Box Test",
    category: "statistics-probability",
    complexity: { time: "O(n h)", space: "O(h)" },
    defaultInput: {
        series: [3, 4, 2, 5, 3, 6, 4, 5, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6, 4, 5, 6, 7, 5, 6],
        lags: 6,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the series x of length n and the lag count h",
        "subtract the mean to obtain the centered series",
        "for each lag k compute rho[k] = sum(x[t] x[t-k]) / sum(x[t]^2)",
        "accumulate Q = n (n + 2) * rho[k]^2 / (n - k)",
        "set the degrees of freedom to h and compute the p-value as the chi-square upper tail of Q",
        "done: report Q, the degrees of freedom, and the p-value",
    ],
};

export default module;
