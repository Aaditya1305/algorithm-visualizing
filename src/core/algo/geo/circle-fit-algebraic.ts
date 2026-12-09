/**
 * circle-fit-algebraic.ts – Algebraic Circle Fit (Kåsa)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Fit a circle to a cloud of points by minimizing the ALGEBRAIC distance.
 * Write the circle as
 *
 *   x² + y² + D x + E y + F = 0
 *
 * and choose D, E, F to minimize Σ (x_i² + y_i² + D x_i + E y_i + F)².
 * Setting the gradient to zero gives a 3×3 normal-equation system:
 *
 *   [ Sxx Sxy Sx ] [D]   [ -Sxz ]
 *   [ Sxy Syy Sy ] [E] = [ -Syz ]
 *   [ Sx  Sy  n  ] [F]   [ -Sz  ]
 *
 * with z = x² + y². The solution maps back to
 *
 *   center = (-D/2, -E/2),   radius = sqrt(center·center - F).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) to accumulate the sums plus O(1) for the 3×3 solve
 *   Space: O(n) for the points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Points are nodes; the ones already accumulated are GREY (visited).
 *   - The point being accumulated is YELLOW (comparing).
 *   - The fitted center is BLUE (active).
 *   - The fitted circle is drawn as a GREEN (sorted) polyline.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Kåsa is a linear least-squares method: fast, but biased for short arcs.
 *   - Exact points on a circle are recovered exactly (up to rounding).
 *   - Collinear points make the system singular; the module falls back to the
 *     centroid instead of producing NaN.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Determinant of a 3×3 matrix given row-major. */
function det3(m: number[][]): number {
    const a = m[0]![0]!;
    const b = m[0]![1]!;
    const c = m[0]![2]!;
    const d = m[1]![0]!;
    const e = m[1]![1]!;
    const f = m[1]![2]!;
    const g = m[2]![0]!;
    const h = m[2]![1]!;
    const i = m[2]![2]!;
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}

/** Circle geometry produced by the fit. */
interface Fit {
    center: Pt;
    radius: number;
    determinant: number;
    degenerate: boolean;
}

/**
 * Build nodes and edges for a frame.
 *
 * @param points The input points.
 * @param processed How many points have been accumulated.
 * @param current Index of the point being processed, or -1.
 * @param fit The fitted circle, once known.
 * @param states Optional entity id → state overrides.
 * @returns Point nodes, an optional center node, and an optional circle.
 */
function makeEntities(
    points: Pt[],
    processed: number,
    current: number,
    fit: Fit | null,
    states: Map<string, EntityState> = new Map(),
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    points.forEach(([x, y], index) => {
        entities.push({
            id: `pt-${index}`,
            type: "node" as const,
            label: String(index),
            value: [x, y],
            state:
                states.get(`pt-${index}`) ??
                (index === current ? "comparing" : index < processed ? "visited" : "unvisited"),
            x: x * 30,
            y: -y * 30,
            width: 0,
            height: 0,
            metadata: { index, x, y },
        });
    });

    if (!fit) {
        return { entities, edges };
    }

    const [cx, cy] = fit.center;
    entities.push({
        id: "center",
        type: "node" as const,
        label: "C",
        value: [cx, cy],
        state: states.get("center") ?? "active",
        x: cx * 30,
        y: -cy * 30,
        width: 0,
        height: 0,
        metadata: { x: cx, y: cy },
    });

    if (fit.radius > 1e-9) {
        const segments = 36;
        for (let k = 0; k < segments; k += 1) {
            const angle = (2 * Math.PI * k) / segments;
            const x = cx + fit.radius * Math.cos(angle);
            const y = cy + fit.radius * Math.sin(angle);
            entities.push({
                id: `circ-${k}`,
                type: "node" as const,
                label: "",
                value: [x, y],
                state: "idle",
                x: x * 30,
                y: -y * 30,
                width: 0,
                height: 0,
                metadata: { k },
            });
            edges.push({
                id: `circ-edge-${k}`,
                sourceId: `circ-${k}`,
                targetId: `circ-${(k + 1) % segments}`,
                label: "",
                state: "sorted",
                directed: false,
            });
        }
        edges.push({
            id: "radius",
            sourceId: "center",
            targetId: "circ-0",
            label: fit.radius.toFixed(3),
            state: "path",
            directed: false,
        });
    }

    return { entities, edges };
}

/**
 * The Algebraic Circle Fit generator.
 *
 * @param input `{ points }` – points to fit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points: Pt[] = (task.points ?? [
        [2, 4],
        [5, 1],
        [8, 4],
        [5, 7],
        [7.1, 5.9],
        [2.9, 5.9],
        [7.1, 2.1],
        [2.9, 2.1],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const n = points.length;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        processed: number,
        current: number,
        fit: Fit | null,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(points, processed, current, fit, states);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { points: n, ...meta },
        };
    };

    yield emit(`Fit a circle to ${n} points by least squares.`, 0, 0, -1, null, new Map(), {
        degenerate: false,
    });

    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    let sz = 0;
    let sxz = 0;
    let syz = 0;

    for (let i = 0; i < n; i += 1) {
        const [x, y] = points[i] as Pt;
        const z = x * x + y * y;
        sx += x;
        sy += y;
        sxx += x * x;
        syy += y * y;
        sxy += x * y;
        sz += z;
        sxz += x * z;
        syz += y * z;

        yield emit(
            `Accumulate point ${i} = (${x}, ${y}): Sx = ${sx.toFixed(2)}, Sy = ${sy.toFixed(2)}, Sz = ${sz.toFixed(2)}.`,
            1,
            i + 1,
            i,
            null,
            new Map([[`pt-${i}`, "comparing"]]),
            { processed: i + 1 },
        );
    }

    const matrix: number[][] = [
        [sxx, sxy, sx],
        [sxy, syy, sy],
        [sx, sy, n],
    ];
    const rhs: number[] = [-sxz, -syz, -sz];
    const det = n === 0 ? 0 : det3(matrix);

    yield emit(
        `Normal equations built: determinant = ${det.toFixed(4)}.`,
        2,
        n,
        -1,
        null,
        new Map(points.map((_, i) => [`pt-${i}`, "visited"] as [string, EntityState])),
        { determinant: Number(det.toFixed(6)) },
    );

    let fit: Fit;
    if (n >= 3 && Math.abs(det) > 1e-12) {
        const mx = (col: number): number[][] =>
            matrix.map((row, r) => row.map((value, c) => (c === col ? (rhs[r] as number) : value)));
        const d = det3(mx(0)) / det;
        const e = det3(mx(1)) / det;
        const f = det3(mx(2)) / det;
        const cx = -d / 2;
        const cy = -e / 2;
        const r2 = cx * cx + cy * cy - f;
        fit = {
            center: [cx, cy],
            radius: r2 > 0 ? Math.sqrt(r2) : 0,
            determinant: det,
            degenerate: false,
        };
    } else {
        // Fewer than three points, or a singular system (collinear points).
        const cx = n === 0 ? 0 : sx / n;
        const cy = n === 0 ? 0 : sy / n;
        let radius = 0;
        for (const [x, y] of points) {
            radius = Math.max(radius, Math.hypot(x - cx, y - cy));
        }
        fit = { center: [cx, cy], radius, determinant: det, degenerate: true };
    }

    yield emit(
        `Center = (${fit.center[0].toFixed(4)}, ${fit.center[1].toFixed(4)}).`,
        3,
        n,
        -1,
        fit,
        new Map([["center", "active"]]),
        { x: Number(fit.center[0].toFixed(6)), y: Number(fit.center[1].toFixed(6)) },
    );

    yield emit(
        `Radius = sqrt(center·center - F) = ${fit.radius.toFixed(4)}.`,
        4,
        n,
        -1,
        fit,
        new Map([["center", "active"]]),
        { radius: Number(fit.radius.toFixed(6)) },
    );

    yield emit(
        fit.degenerate
            ? "Degenerate point set – the system is singular, so the centroid fallback is shown."
            : "The algebraic least-squares circle balances the signed errors of all points.",
        5,
        n,
        -1,
        fit,
        new Map([["center", "active"]]),
        { radius: Number(fit.radius.toFixed(6)) },
    );

    yield emit(
        `Answer: center (${fit.center[0].toFixed(3)}, ${fit.center[1].toFixed(3)}), radius ${fit.radius.toFixed(3)}.`,
        6,
        n,
        -1,
        fit,
        new Map<string, EntityState>([["center", "sorted"]]),
        {
            x: Number(fit.center[0].toFixed(6)),
            y: Number(fit.center[1].toFixed(6)),
            radius: Number(fit.radius.toFixed(6)),
            degenerate: fit.degenerate,
        },
    );
}

/** The Algebraic Circle Fit module, registered with the engine. */
const module: AlgorithmModule = {
    id: "circle-fit-algebraic",
    name: "Circle Fit (Algebraic)",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        points: [
            [2, 4],
            [5, 1],
            [8, 4],
            [5, 7],
            [7.1, 5.9],
            [2.9, 5.9],
            [7.1, 2.1],
            [2.9, 2.1],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set up the normal-equation sums from the points",
        "for each point (x, y): accumulate Sx, Sy, Sxx, Syy, Sxy, Sz, Sxz, Syz",
        "solve the 3x3 system for D, E, F in x² + y² + D x + E y + F = 0",
        "center <- (-D/2, -E/2)",
        "radius <- sqrt(center·center - F)",
        "the circle minimizes the algebraic distance to every point",
        "answer <- the fitted center and radius",
    ],
    education: {
        intuition:
            "A circle is linear in disguise. Expanding (x - cx)² + (y - cy)² = r² gives x² + y² + D x + E y + F = 0, which is linear in D, E, F. So the best circle is an ordinary least-squares line fit in the lifted features x, y, and x² + y². The center and radius are read back from the coefficients.",
        invariants: [
            "The sums Sx, Sy, ..., Sz are exactly the entries of the normal matrix and its right side.",
            "center = (-D/2, -E/2) regardless of the fit quality.",
            "radius² = center·center - F, and is clamped to zero if rounding makes it negative.",
        ],
        correctness:
            "Minimizing a sum of squares is equivalent to solving the normal equations AᵀA u = Aᵀb, which is exactly the 3×3 system built from the sums. When the determinant is nonzero the solution is unique and minimizes the algebraic residual. When it vanishes (collinear or too few points) the minimizer is not unique, so the module reports the centroid fallback instead of an arbitrary or NaN answer.",
        complexityRationale:
            "One pass over n points fills the eight sums, and solving a constant-size 3×3 system costs O(1), so the total is O(n) time and O(n) space for the points.",
        uses: [
            "Fitting circles to scanned edges and wheels",
            "Calibration from measured points on a disc",
            "Initialization for geometric (Taubin/Pratt) circle fits",
        ],
        references: [
            "Kåsa, I., 'A circle fitting procedure and its error analysis', IEEE Trans. Instrumentation and Measurement, 1976",
            "Gander, Golub, and Strebel, 'Least-squares fitting of circles and ellipses', BIT, 1994",
            "Chernov, N., Circular and Linear Regression, Springer, 2010",
        ],
        workedExample:
            "For the four points (0,0), (4,0), (4,4), (0,4) the sums give the system that yields D = -4, E = -4, F = 0. Then center = (2, 2) and radius = sqrt(4 + 4 - 0) = 2.83, the circle through the corners, as expected.",
    },
};

export default module;
