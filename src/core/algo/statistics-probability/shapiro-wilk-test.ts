/**
 * shapiro-wilk-test.ts - Shapiro-Wilk Normality Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Shapiro-Wilk test asks whether a sample could plausibly come from a
 * normal distribution. It compares the ordered sample against the expected
 * order statistics of a standard normal in a least-squares sense:
 *
 *   m_i = Phi^-1((i - 0.375) / (n + 0.25))     (Blom plotting positions)
 *   a_i = m_i / sqrt(sum m_i^2)
 *   b   = sum a_i x_(i)
 *   W   = b^2 / sum (x_i - mean)^2
 *
 * W is close to one for normal data and small for skewed or heavy-tailed data.
 * The p-value is estimated by Monte Carlo: many seeded standard-normal samples
 * of the same size are scored, and p is the fraction whose W is no larger than
 * the observed one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n + B n log n) for B Monte Carlo replicates
 *   Space: O(n) for the sample and one replicate
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each ordered pair (expected score, observed value) is a node: a Q-Q plot.
 *   - Consecutive points are joined to show how straight the plot is.
 *   - The final frame colors the whole plot and reports W and p.
 *
 * References: Shapiro and Wilk, "An Analysis of Variance Test for Normality",
 * Biometrika, 1965; Royston, "Algorithm AS 181", 1982.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface ShapiroInput {
    sample?: number[];
    seed?: number;
    simulations?: number;
}

const defaultSample = [2.1, 1.8, 2.4, 2.0, 2.2, 1.9, 2.3, 2.05, 1.95, 2.15];

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Standard normal quantile via Acklam's rational approximation. */
function invNormal(p: number): number {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const low = 0.02425;
    if (p < low) {
        const q = Math.sqrt(-2 * Math.log(p));
        return (((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
    }
    if (p > 1 - low) {
        const q = Math.sqrt(-2 * Math.log(1 - p));
        return -(((((c[0]! * q + c[1]!) * q + c[2]!) * q + c[3]!) * q + c[4]!) * q + c[5]!) / ((((d[0]! * q + d[1]!) * q + d[2]!) * q + d[3]!) * q + 1);
    }
    const q = p - 0.5;
    const r = q * q;
    return (((((a[0]! * r + a[1]!) * r + a[2]!) * r + a[3]!) * r + a[4]!) * r + a[5]!) * q / (((((b[0]! * r + b[1]!) * r + b[2]!) * r + b[3]!) * r + b[4]!) * r + 1);
}

/** One standard normal draw by the Box-Muller transform. */
function normalDraw(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** The W statistic from an already sorted sample and its coefficients. */
function wilkStatistic(sorted: number[], coefficients: number[]): { b: number; ss: number; w: number } {
    const n = sorted.length;
    const mean = sorted.reduce((sum, value) => sum + value, 0) / (n || 1);
    let b = 0;
    let ss = 0;
    for (let i = 0; i < n; i += 1) {
        b += (coefficients[i] ?? 0) * (sorted[i] ?? 0);
        ss += ((sorted[i] ?? 0) - mean) ** 2;
    }
    const w = ss === 0 ? 1 : Math.min(1, Math.max(0, (b * b) / ss));
    return { b, ss, w };
}

/** Build the Q-Q plot nodes. */
function makeEntities(m: number[], sorted: number[], current: number, done: boolean, scaleY: (value: number) => number): VisualEntity[] {
    return sorted.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === current) {
            state = "comparing";
        } else if (index < current) {
            state = "visited";
        }
        const x = 160 + (m[index] ?? 0) * 55;
        return {
            id: `q-${index}`,
            type: "node" as const,
            label: `${(m[index] ?? 0).toFixed(2)}`,
            value: [m[index] ?? 0, value],
            state,
            x,
            y: scaleY(value),
            width: 0,
            height: 0,
            metadata: { index, expected: m[index] ?? 0, observed: value },
        };
    });
}

function makeEdges(count: number, visible: boolean): VisualEdge[] {
    if (!visible) return [];
    const edges: VisualEdge[] = [];
    for (let i = 0; i + 1 < count; i += 1) {
        edges.push({ id: `qq-${i}`, sourceId: `q-${i}`, targetId: `q-${i + 1}`, label: "", state: "idle", directed: false });
    }
    return edges;
}

/** The Shapiro-Wilk generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ShapiroInput | null) ?? {};
    const raw = Array.isArray(task.sample) ? task.sample.map(Number).filter((value) => Number.isFinite(value)) : defaultSample;
    const values = raw.length >= 3 ? raw : defaultSample;
    const n = values.length;
    const seed = Math.floor(Number(task.seed ?? 3)) || 3;
    const simulations = Math.min(1000, Math.max(50, Math.floor(Number(task.simulations ?? 200)) || 200));
    const rng = makeRng(seed);

    const sorted = [...values].sort((a, b) => a - b);
    const minValue = sorted[0] ?? 0;
    const maxValue = sorted[n - 1] ?? 0;
    const span = maxValue - minValue || 1;
    const scaleY = (value: number): number => 280 - ((value - minValue) / span) * 220;
    const m = sorted.map((_value, i) => invNormal((i + 0.625) / (n + 0.25)));

    const base = { n, seed, simulations };

    yield {
        stepNumber: 0,
        entities: makeEntities(m.map((_v, i) => i), sorted, -1, false, scaleY),
        edges: [],
        description: `Read a sample of ${n} values; preparing the normality test.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, phase: "read" },
    };

    yield {
        stepNumber: 1,
        entities: makeEntities(m.map((_v, i) => i), sorted, -1, false, scaleY),
        edges: [],
        description: `Sorted the sample from ${minValue.toFixed(2)} to ${maxValue.toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { ...base, phase: "sort", sorted: sorted.slice() },
    };

    let step = 2;
    for (let i = 0; i < n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(m, sorted, i, false, scaleY),
            edges: [],
            description: `Expected score m_${i} = Phi^-1(${((i + 0.625) / (n + 0.25)).toFixed(3)}) = ${(m[i] ?? 0).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { ...base, phase: "scores", current: i, m: m.slice() },
        };
        step += 1;
    }

    const norm = Math.sqrt(m.reduce((sum, value) => sum + value * value, 0)) || 1;
    const a = m.map((value) => value / norm);

    yield {
        stepNumber: step,
        entities: makeEntities(m, sorted, -1, false, scaleY),
        edges: makeEdges(n, true),
        description: `Normalized the scores into coefficients a_i = m_i / ${norm.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { ...base, phase: "coefficients", a: a.slice() },
    };
    step += 1;

    let b = 0;
    for (let i = 0; i < n; i += 1) {
        b += (a[i] ?? 0) * (sorted[i] ?? 0);
        yield {
            stepNumber: step,
            entities: makeEntities(m, sorted, i, false, scaleY),
            edges: makeEdges(n, true),
            description: `Accumulated b = sum a_i x_(i) = ${b.toFixed(4)} after term ${i}.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { ...base, phase: "accumulate", current: i, b },
        };
        step += 1;
    }

    const { ss, w } = wilkStatistic(sorted, a);
    const mean = sorted.reduce((sum, value) => sum + value, 0) / n;
    yield {
        stepNumber: step,
        entities: makeEntities(m, sorted, -1, false, scaleY),
        edges: makeEdges(n, true),
        description: `W = b^2 / sum (x_i - mean)^2 = ${(b * b).toFixed(4)} / ${ss.toFixed(4)} = ${w.toFixed(5)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { ...base, phase: "statistic", b, ss, W: w, mean },
    };
    step += 1;

    let exceed = 0;
    for (let simulation = 0; simulation < simulations; simulation += 1) {
        const gaussian = Array.from({ length: n }, () => normalDraw(rng)).sort((x, y) => x - y);
        if (wilkStatistic(gaussian, a).w <= w) exceed += 1;
    }
    const pValue = (1 + exceed) / (simulations + 1);

    yield {
        stepNumber: step,
        entities: makeEntities(m, sorted, -1, false, scaleY),
        edges: makeEdges(n, true),
        description: `${exceed} of ${simulations} simulated normal samples scored no higher than W; p = ${pValue.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...base, phase: "pvalue", W: w, p: pValue, exceed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(m, sorted, -1, true, scaleY),
        edges: makeEdges(n, true),
        description: `Done: W = ${w.toFixed(5)}, Monte Carlo p = ${pValue.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { ...base, phase: "done", W: w, p: pValue, b, ss, a: a.slice(), m: m.slice(), sorted: sorted.slice() },
    };
}

/** The Shapiro-Wilk module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Normal data, plotted against the quantiles a normal distribution should produce, falls close to a straight line. The Shapiro-Wilk statistic measures how much of the sample's spread is explained by that line: it correlates the ordered values with the expected normal scores and divides by the total spread. A value near one means the points lie on the line; a small value means they bend away.",
        invariants: [
            "W always lies between zero and one because it is a squared correlation-like ratio.",
            "W is unchanged by shifting or positively rescaling the sample.",
            "The coefficients a_i sum to zero and have unit squared norm.",
        ],
        correctness:
            "The numerator b is the projection of the ordered sample onto the normalized expected-score direction, and the denominator is the total centered sum of squares. By Cauchy-Schwarz the ratio is at most one, with equality exactly when the ordered values are an affine function of the expected scores, that is, perfectly normal in the plot sense. The Monte Carlo p-value is a valid estimate of the null tail probability because each replicate is drawn from the exact null distribution. The test checks the affine invariance and the bound.",
        complexityRationale:
            "Sorting costs O(n log n) and each W evaluation is a single O(n) pass, so B replicates cost O(B n) plus the sort of each replicate, O(B n log n) overall. Space is O(n) for the sample and one working replicate.",
        uses: [
            "Checking normality assumptions before t-tests or ANOVA",
            "Residual diagnostics in regression",
            "Quality control on measurement distributions",
        ],
        references: [
            "Shapiro and Wilk, An Analysis of Variance Test for Normality, Biometrika, 1965",
            "Royston, Algorithm AS 181: The W Test for Normality, 1982",
            "Acklam, An algorithm for computing the inverse normal CDF, 2003",
        ],
        workedExample:
            "Ten values clustered symmetrically around two give a Q-Q plot close to a straight line and W near 0.98, so the Monte Carlo p-value is large. Replacing the sample with a strongly skewed set bends the plot at the upper end, drops W, and makes most simulated normal samples score higher, so p becomes small.",
    },
    id: "shapiro-wilk-test",
    name: "Shapiro-Wilk Test",
    category: "statistics-probability",
    complexity: { time: "O(n log n + B n log n)", space: "O(n)" },
    defaultInput: { seed: 3, simulations: 200 },
    visualType: "point",
    run,
    pseudocode: [
        "read the sample of size n",
        "sort the sample in increasing order",
        "compute the expected normal scores m_i from the plotting positions",
        "normalize them into coefficients a_i = m_i / sqrt(sum m_i^2)",
        "accumulate b = sum a_i x_(i)",
        "form W = b^2 / sum (x_i - mean)^2",
        "estimate the p-value by Monte Carlo from seeded normal samples",
        "done: report W and p",
    ],
};

export default module;
