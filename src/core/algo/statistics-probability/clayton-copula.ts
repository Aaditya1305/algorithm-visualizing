/**
 * clayton-copula.ts - Clayton Copula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copula separates the dependence between two variables from their marginal
 * distributions. The Clayton copula
 *
 *   C(u, v) = (u^-theta + v^-theta - 1)^(-1/theta),   theta > 0
 *
 * has strong lower-tail dependence: two variables become tightly coupled near
 * zero but stay looser near one. The parameter theta controls how pronounced
 * that asymmetry is. This demo evaluates the copula on a grid and reports the
 * lower-tail dependence coefficient 2^(-1/theta).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid^2) evaluations
 *   Space: O(grid^2) for the displayed surface
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Cells are the grid values of the copula surface.
 *   - The last row and column are the boundary where one argument equals one.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const EPS = 1e-12;

interface ClaytonInput {
    theta?: number;
    grid?: number;
}

function makeCells(
    rows: number,
    cols: number,
    valueAt: (r: number, c: number) => number,
    labelAt: (r: number, c: number) => string,
    stateAt: (r: number, c: number) => EntityState,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: labelAt(r, c),
                value: valueAt(r, c),
                state: stateAt(r, c),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ClaytonInput | null) ?? {};
    const theta = typeof task.theta === "number" && task.theta > 0 ? task.theta : 2;
    const grid = typeof task.grid === "number" ? Math.max(2, Math.min(8, Math.floor(task.grid))) : 5;
    const us = Array.from({ length: grid }, (_v, k) => (k + 1) / grid);
    const base = { rows: grid, cols: grid, theta, grid };

    const aMatrix: number[][] = [];
    for (let r = 0; r < grid; r += 1) {
        const row: number[] = [];
        for (let c = 0; c < grid; c += 1) {
            row.push(Math.pow(us[r]!, -theta) + Math.pow(us[c]!, -theta) - 1);
        }
        aMatrix.push(row);
    }
    const clamped = aMatrix.map((row) => row.map((a) => Math.max(a, EPS)));
    const cMatrix = clamped.map((row) => row.map((a) => Math.pow(a, -1 / theta)));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(grid, grid, () => 0, () => "?", () => "idle"),
        edges: [],
        description: `Clayton copula with theta = ${theta} on a ${grid} by ${grid} grid.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r) => us[r]!,
            (r, c) => `${us[r]!.toFixed(2)}|${us[c]!.toFixed(2)}`,
            () => "idle",
        ),
        edges: [],
        description: "Chose grid values of u and v from 1/grid up to 1.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, us },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => aMatrix[r]![c]!,
            (r, c) => aMatrix[r]![c]!.toFixed(3),
            () => "comparing",
        ),
        edges: [],
        description: "Computed A = u^-theta + v^-theta - 1 for every cell.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, aMatrix },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => clamped[r]![c]!,
            (r, c) => clamped[r]![c]!.toFixed(3),
            () => "comparing",
        ),
        edges: [],
        description: "Guarded A with a small positive floor; on the open unit square A is already at least one.",
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, minA: Math.min(...clamped.flat()) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => cMatrix[r]![c]!,
            (r, c) => cMatrix[r]![c]!.toFixed(3),
            () => "sorted",
        ),
        edges: [],
        description: "Raised each A to the power -1/theta to obtain the copula value C.",
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, cMatrix },
    };
    step += 1;

    let maxBoundaryError = 0;
    for (let r = 0; r < grid; r += 1) {
        for (let c = 0; c < grid; c += 1) {
            const onBoundary = r === grid - 1 || c === grid - 1;
            if (!onBoundary) continue;
            const expected = r === grid - 1 && c === grid - 1 ? 1 : r === grid - 1 ? us[c]! : us[r]!;
            maxBoundaryError = Math.max(maxBoundaryError, Math.abs(cMatrix[r]![c]! - expected));
        }
    }
    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => cMatrix[r]![c]!,
            (r, c) => cMatrix[r]![c]!.toFixed(3),
            (r, c) => (r === grid - 1 || c === grid - 1 ? "highlight" : "sorted"),
        ),
        edges: [],
        description: `Boundary check: C(u, 1) = u and C(1, v) = v, maximum error ${maxBoundaryError.toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, cMatrix, maxBoundaryError },
    };
    step += 1;

    const tailDependence = Math.pow(2, -1 / theta);
    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => cMatrix[r]![c]!,
            (r, c) => cMatrix[r]![c]!.toFixed(3),
            () => "sorted",
        ),
        edges: [],
        description: `Lower-tail dependence coefficient is 2^(-1/theta) = ${tailDependence.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, cMatrix, tailDependence },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(
            grid,
            grid,
            (r, c) => cMatrix[r]![c]!,
            (r, c) => cMatrix[r]![c]!.toFixed(3),
            () => "sorted",
        ),
        edges: [],
        description: `Done: Clayton surface with theta ${theta} and tail dependence ${tailDependence.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, cMatrix, tailDependence, complete: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Marginals tell you how each variable behaves alone; a copula tells you how they move together. Clayton's family is asymmetric: it concentrates dependence in the lower tail, so small values of u and v tend to arrive together while large values are less tightly linked. Increasing theta sharpens that effect and raises the tail-dependence coefficient.",
        invariants: [
            "C(u, 1) = u and C(1, v) = v for every u, v in (0, 1].",
            "C is non-decreasing in each argument.",
            "For theta > 0, A = u^-theta + v^-theta - 1 is at least one on the unit square.",
        ],
        correctness:
            "On the unit square each reciprocal power is at least one, so A is at least one and raising it to a negative power is well defined. Setting v = 1 makes A = u^-theta, whose -1/theta power is u, proving the boundary identity. Since x^-theta decreases in x, C increases with u and v. The tail coefficient follows from the limit of C(t, t)/t as t tends to zero, giving 2^(-1/theta).",
        complexityRationale:
            "The surface has grid squared entries and each evaluation is a constant number of powers, so time and space are O(grid^2).",
        uses: [
            "Modeling dependent financial losses",
            "Bivariate survival and reliability data",
            "Simulating correlated inputs with lower-tail coupling",
        ],
        references: [
            "Clayton, A model for association in bivariate life tables, Biometrika 1978",
            "Nelsen, An Introduction to Copulas, Springer",
        ],
        workedExample:
            "With theta = 2, u = v = 0.5: A = 4 + 4 - 1 = 7, so C = 7^(-0.5) = 0.3780. With u = 0.5 and v = 1: A = 4 + 1 - 1 = 4, and C = 4^(-0.5) = 0.5 = u, as the boundary identity requires.",
    },
    id: "clayton-copula",
    name: "Clayton Copula",
    category: "statistics-probability",
    complexity: { time: "O(grid^2)", space: "O(grid^2)" },
    defaultInput: { theta: 2, grid: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the dependence parameter theta and the grid resolution",
        "choose grid values of u and v in (0, 1]",
        "for each cell compute A = u^-theta + v^-theta - 1",
        "guard A with a small positive floor before the power",
        "set the copula value C = A^(-1/theta)",
        "check the boundary identity C(u, 1) = u and C(1, v) = v",
        "compute the lower-tail dependence coefficient 2^(-1/theta)",
        "done: report the copula surface and the tail dependence",
    ],
};

export default module;
