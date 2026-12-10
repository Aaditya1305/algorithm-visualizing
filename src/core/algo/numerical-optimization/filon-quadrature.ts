/**
 * filon-quadrature.ts - Filon Quadrature for Oscillatory Integrals
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Integrating f(x) cos(kx) with a plain composite rule needs many panels,
 * because each oscillation of the cosine must be resolved. Filon's idea is to
 * interpolate only the slowly varying envelope f with a low-degree polynomial
 * on each panel, then integrate the polynomial times the oscillation exactly.
 * This module uses a quadratic through three equally spaced samples per double
 * panel and computes the cosine and sine integrals at the same time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(panels) for a fixed number of subintervals
 *   Space: O(panels) for the displayed panel rows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per pair of subintervals: nodes, samples, and partial sums.
 *   - The row being processed is yellow; finished rows are green.
 *   - Metadata carries the basis weights and the running totals.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const COLS = ["x0", "x1", "x2", "f0", "f1", "f2", "cos", "sin"];

/** Evaluate a polynomial given low-to-high coefficients. */
export function evaluatePolynomial(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) {
        value = value * x + (coefficients[i] ?? 0);
    }
    return value;
}

/** Exact moments of x^m cos(kx) over [lo, hi], for m from 0 to maxDegree. */
export function cosineMoments(maxDegree: number, lo: number, hi: number, k: number): number[] {
    const moments: number[] = [];
    if (Math.abs(k) < 1e-12) {
        for (let m = 0; m <= maxDegree; m += 1) {
            moments.push((Math.pow(hi, m + 1) - Math.pow(lo, m + 1)) / (m + 1));
        }
        return moments;
    }
    let integralCos = (Math.sin(k * hi) - Math.sin(k * lo)) / k;
    let integralSin = (Math.cos(k * lo) - Math.cos(k * hi)) / k;
    moments.push(integralCos);
    for (let m = 1; m <= maxDegree; m += 1) {
        const previousCos = integralCos;
        const previousSin = integralSin;
        const highPower = Math.pow(hi, m);
        const lowPower = Math.pow(lo, m);
        integralCos =
            (highPower * Math.sin(k * hi) - lowPower * Math.sin(k * lo)) / k -
            (m / k) * previousSin;
        integralSin =
            -(highPower * Math.cos(k * hi) - lowPower * Math.cos(k * lo)) / k +
            (m / k) * previousCos;
        moments.push(integralCos);
    }
    return moments;
}

/** Exact moments of x^m sin(kx) over [lo, hi], for m from 0 to maxDegree. */
export function sineMoments(maxDegree: number, lo: number, hi: number, k: number): number[] {
    const moments: number[] = [];
    if (Math.abs(k) < 1e-12) {
        return new Array<number>(maxDegree + 1).fill(0);
    }
    let integralCos = (Math.sin(k * hi) - Math.sin(k * lo)) / k;
    let integralSin = (Math.cos(k * lo) - Math.cos(k * hi)) / k;
    moments.push(integralSin);
    for (let m = 1; m <= maxDegree; m += 1) {
        const previousCos = integralCos;
        const previousSin = integralSin;
        const highPower = Math.pow(hi, m);
        const lowPower = Math.pow(lo, m);
        integralCos =
            (highPower * Math.sin(k * hi) - lowPower * Math.sin(k * lo)) / k -
            (m / k) * previousSin;
        integralSin =
            -(highPower * Math.cos(k * hi) - lowPower * Math.cos(k * lo)) / k +
            (m / k) * previousCos;
        moments.push(integralSin);
    }
    return moments;
}

/** Monomial coefficients of the i-th Lagrange basis polynomial on three nodes. */
export function lagrangeCoefficients(nodes: number[], i: number): number[] {
    let coefficients = [1];
    let denominator = 1;
    for (let j = 0; j < nodes.length; j += 1) {
        if (j === i) continue;
        const next = new Array<number>(coefficients.length + 1).fill(0);
        for (let d = 0; d < coefficients.length; d += 1) {
            next[d] = (next[d] ?? 0) - (coefficients[d] ?? 0) * (nodes[j] ?? 0);
            next[d + 1] = (next[d + 1] ?? 0) + (coefficients[d] ?? 0);
        }
        coefficients = next;
        denominator *= (nodes[i] ?? 0) - (nodes[j] ?? 0);
    }
    return coefficients.map((coefficient) => coefficient / denominator);
}

/** Filon weights for cos(kx) and sin(kx) on one double panel. */
export function filonWeights(nodes: number[], k: number): { cos: number[]; sin: number[] } {
    const lo = nodes[0] ?? 0;
    const hi = nodes[nodes.length - 1] ?? 0;
    const cosM = cosineMoments(2, lo, hi, k);
    const sinM = sineMoments(2, lo, hi, k);
    const cos: number[] = [];
    const sin: number[] = [];
    for (let i = 0; i < nodes.length; i += 1) {
        const basis = lagrangeCoefficients(nodes, i);
        cos.push(
            basis.reduce((sum, coefficient, degree) => sum + coefficient * (cosM[degree] ?? 0), 0),
        );
        sin.push(
            basis.reduce((sum, coefficient, degree) => sum + coefficient * (sinM[degree] ?? 0), 0),
        );
    }
    return { cos, sin };
}

interface PanelRow {
    nodes: number[];
    samples: number[];
    cos: number;
    sin: number;
    totalCos: number;
    totalSin: number;
}

function makeCells(
    rows: PanelRow[],
    panels: number,
    active: number,
    weights: { cos: number[]; sin: number[] } | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < panels; row += 1) {
        const data = rows[row];
        const values = data
            ? [...data.nodes, ...data.samples, data.cos, data.sin]
            : new Array<number>(COLS.length).fill(0);
        for (let col = 0; col < COLS.length; col += 1) {
            const value = values[col] ?? 0;
            const isWeight = weights !== null && col >= 3 && col < 6;
            const state: EntityState =
                row === active
                    ? isWeight
                        ? "highlight"
                        : "comparing"
                    : row < active
                      ? "sorted"
                      : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: Math.abs(value) < 1e-12 ? "0" : value.toFixed(4),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    role: COLS[col] ?? "value",
                    weight: isWeight ? (weights?.cos[col - 3] ?? 0) : 0,
                },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            a?: number;
            b?: number;
            k?: number;
            panels?: number;
            coefficients?: number[];
        } | null) ?? {};
    const a = typeof task.a === "number" && Number.isFinite(task.a) ? task.a : 0;
    const b = typeof task.b === "number" && Number.isFinite(task.b) && task.b > a ? task.b : a + 1;
    const k = typeof task.k === "number" && Number.isFinite(task.k) ? task.k : 8;
    const panels =
        typeof task.panels === "number" ? Math.max(1, Math.min(8, Math.trunc(task.panels))) : 4;
    const coefficients =
        Array.isArray(task.coefficients) && task.coefficients.length > 0
            ? task.coefficients.map((value) => Number(value) || 0)
            : [1, 0, 1];

    const h = (b - a) / (2 * panels);
    const rows: PanelRow[] = [];
    let totalCos = 0;
    let totalSin = 0;

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        active: number,
        weights: { cos: number[]; sin: number[] } | null,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(rows, panels, active, weights),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    const base = { rows: panels, cols: COLS.length, panels, h, k, a, b };
    yield push(
        0,
        `Integrate f(x) = ${coefficients.map((c, i) => (i === 0 ? `${c}` : `${c}x^${i}`)).join(" + ")} against cos(${k}x) and sin(${k}x) on [${a}, ${b}].`,
        -1,
        null,
        {
            ...base,
            phase: "init",
            cosTotal: 0,
            sinTotal: 0,
        },
    );
    yield push(
        1,
        `Split into ${2 * panels} subintervals of width ${h.toFixed(6)} and process them in pairs.`,
        -1,
        null,
        {
            ...base,
            phase: "setup",
            cosTotal: 0,
            sinTotal: 0,
        },
    );

    for (let panel = 0; panel < panels; panel += 1) {
        const x0 = a + 2 * panel * h;
        const x1 = x0 + h;
        const x2 = x0 + 2 * h;
        const nodes = [x0, x1, x2];
        const samples = nodes.map((x) => evaluatePolynomial(coefficients, x));
        const weights = filonWeights(nodes, k);
        const row: PanelRow = { nodes, samples, cos: 0, sin: 0, totalCos, totalSin };
        rows.push(row);

        yield push(
            2,
            `Panel ${panel}: nodes ${x0.toFixed(4)}, ${x1.toFixed(4)}, ${x2.toFixed(4)}.`,
            panel,
            null,
            {
                ...base,
                phase: "nodes",
                panel,
                nodes,
                samples,
                cosTotal: totalCos,
                sinTotal: totalSin,
            },
        );
        yield push(
            3,
            `Fit the quadratic through samples ${samples.map((s) => s.toFixed(4)).join(", ")}.`,
            panel,
            null,
            {
                ...base,
                phase: "fit",
                panel,
                nodes,
                samples,
                cosTotal: totalCos,
                sinTotal: totalSin,
            },
        );
        yield push(
            4,
            `Cosine weights [${weights.cos.map((w) => w.toFixed(4)).join(", ")}] integrate each basis against cos(${k}x).`,
            panel,
            weights,
            {
                ...base,
                phase: "cos-weights",
                panel,
                weightsCos: weights.cos,
                cosTotal: totalCos,
                sinTotal: totalSin,
            },
        );
        yield push(
            5,
            `Sine weights [${weights.sin.map((w) => w.toFixed(4)).join(", ")}] integrate each basis against sin(${k}x).`,
            panel,
            weights,
            {
                ...base,
                phase: "sin-weights",
                panel,
                weightsSin: weights.sin,
                cosTotal: totalCos,
                sinTotal: totalSin,
            },
        );

        row.cos = samples.reduce((sum, sample, i) => sum + sample * (weights.cos[i] ?? 0), 0);
        row.sin = samples.reduce((sum, sample, i) => sum + sample * (weights.sin[i] ?? 0), 0);
        totalCos += row.cos;
        totalSin += row.sin;
        row.totalCos = totalCos;
        row.totalSin = totalSin;

        yield push(
            6,
            `Panel ${panel} contributes ${row.cos.toFixed(6)} to the cosine integral and ${row.sin.toFixed(6)} to the sine integral.`,
            panel,
            weights,
            {
                ...base,
                phase: "accumulate",
                panel,
                panelCos: row.cos,
                panelSin: row.sin,
                cosTotal: totalCos,
                sinTotal: totalSin,
            },
        );
    }

    yield push(
        7,
        `All ${panels} panel(s) processed; summing their weighted samples gives the composite Filon rule.`,
        -1,
        null,
        {
            ...base,
            phase: "all-panels",
            cosTotal: totalCos,
            sinTotal: totalSin,
        },
    );
    yield push(
        8,
        `Done: cosine integral ${totalCos.toFixed(8)}, sine integral ${totalSin.toFixed(8)}.`,
        -1,
        null,
        {
            ...base,
            phase: "done",
            cosTotal: totalCos,
            sinTotal: totalSin,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When the integrand oscillates quickly, a standard rule wastes most of its samples chasing the cosine. Filon's rule separates the problem: the envelope f changes slowly and is easy to interpolate, while the oscillation is known exactly. Integrate the interpolation times the cosine in closed form, and the number of panels depends on how fast f varies rather than how fast it oscillates.",
        invariants: [
            "The quadratic on each double panel passes through the three sampled values.",
            "Each basis weight equals the exact integral of that Lagrange basis times the oscillation.",
            "With k equal to zero the weights reduce to Simpson's 1/3, 4/3, 1/3 rule.",
            "The composite sum is the sum of the independent panel contributions.",
        ],
        correctness:
            "On one double panel the interpolating quadratic p2 satisfies p2(xi) = f(xi) at the three nodes, so f(x) - p2(x) vanishes there and the panel error is the integral of that difference times the cosine. Since the integral of p2 times the oscillation is computed exactly from the monomial moments, the only error is the interpolation error carried through the oscillation. Summing over panels gives the stated approximation, and when f itself is quadratic the interpolation error is zero, so the rule is exact for every frequency.",
        complexityRationale:
            "Each panel performs a constant number of operations: three samples, three basis expansions of degree at most two, and a handful of moment terms. With p panels the time is O(p), and storing one row of eight values per panel uses O(p) space. No work grows with the frequency k.",
        uses: [
            "Fourier coefficients of smooth, non-periodic functions",
            "Oscillatory integrals in wave propagation and antenna theory",
            "Spectral methods for Helmholtz-type equations",
        ],
        references: [
            "Filon, On a quadrature formula for trigonometric integrals, Proc. Royal Society of Edinburgh 1928",
            "Davis and Rabinowitz, Methods of Numerical Integration, chapter on oscillatory integrals",
            "Iserles, On the numerical quadrature of highly oscillating integrals, IMA Journal 2004",
        ],
        workedExample:
            "For f(x) = 1 on [0, 1] the cosine integral is sin(k)/k and the sine integral is (1 - cos(k))/k. Every panel has samples all equal to one, so the weighted samples sum to the exact moments of the cosine over the whole interval, and Filon returns the closed form up to rounding. For f(x) = x^2 the rule is also exact because a quadratic is reproduced by the panel interpolation.",
    },
    id: "filon-quadrature",
    name: "Filon Quadrature",
    category: "numerical-optimization",
    complexity: { time: "O(panels)", space: "O(panels)" },
    defaultInput: { a: 0, b: 1, k: 8, panels: 4, coefficients: [1, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the interval [a, b], the frequency k, and the sample values",
        "set h to the subinterval width and process 2n subintervals in pairs",
        "for each pair of subintervals take nodes x0, x1, x2",
        "fit the quadratic through the three samples",
        "integrate each quadratic basis against cos(kx) exactly",
        "integrate each quadratic basis against sin(kx) exactly",
        "add the weighted samples to the running cosine and sine totals",
        "repeat for every pair of subintervals",
        "done: report the cosine and sine integrals",
    ],
};

export default module;
