/**
 * de-boor-b-spline.ts – B-Spline Evaluation (de Boor)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A B-spline curve of degree p is a weighted sum of control points, with
 * weights given by the Cox-de Boor basis functions over a knot vector. de
 * Boor's algorithm evaluates one point of the curve with a triangular
 * recurrence instead of building the basis explicitly:
 *
 *   d[j] = P[j + k - p]                       initially, for j = 0..p
 *   alpha = (u - U[j+k-p]) / (U[j+1+k-r] - U[j+k-p])
 *   d[j] = (1 - alpha) * d[j-1] + alpha * d[j]
 *
 * where k is the knot span containing u. After p rounds the curve point is
 * d[p].
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p^2) per evaluated point
 *   Space: O(p)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Control points and the control polygon are drawn first.
 *   - Intermediate de Boor points appear level by level (YELLOW / comparing).
 *   - The final point for each sample is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 3],
    [2, -1],
    [3, 3],
    [4, 0],
];
const DEFAULT_DEGREE = 3;
const DEFAULT_KNOTS = [0, 0, 0, 0, 0.5, 1, 1, 1, 1];
const DEFAULT_SAMPLES = [0.2, 0.5, 0.8];

function scaled(point: Pt): Pt {
    return [point[0] * 60, -point[1] * 60];
}

function node(id: string, point: Pt, state: EntityState, label: string): VisualEntity {
    const [x, y] = scaled(point);
    return {
        id,
        type: "node",
        label,
        value: [point[0], point[1]],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function lerp(a: Pt, b: Pt, alpha: number): Pt {
    return [a[0] + (b[0] - a[0]) * alpha, a[1] + (b[1] - a[1]) * alpha];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as {
        points?: Pt[];
        degree?: number;
        knots?: number[];
        samples?: number[];
    } | null) ?? {};
    const points = task.points ?? DEFAULT_POINTS;
    const degree = task.degree ?? DEFAULT_DEGREE;
    const knots =
        task.knots ??
        Array.from({ length: points.length + degree + 1 }, (_, i) => {
            if (i <= degree) {
                return 0;
            }
            if (i >= points.length) {
                return 1;
            }
            return (i - degree) / (points.length - degree);
        });
    const samples = task.samples ?? DEFAULT_SAMPLES;
    const n = points.length;
    const p = degree;
    let step = 0;

    const controlNodes = (states: Map<string, EntityState> = new Map()): VisualEntity[] =>
        points.map((point, index) => node(`c-${index}`, point, states.get(`c-${index}`) ?? "idle", `P${index}`));

    const controlEdges = () =>
        points.slice(0, -1).map((_, index) => ({
            id: `ce-${index}`,
            sourceId: `c-${index}`,
            targetId: `c-${index + 1}`,
            label: "",
            state: "idle" as EntityState,
            directed: false,
        }));

    const levelNodes = (d: Pt[], r: number, states: Map<string, EntityState> = new Map()): VisualEntity[] =>
        d.map((point, j) => {
            const id = `d-${r}-${j}`;
            return node(id, point, states.get(id) ?? "active", `(${point[0].toFixed(2)}, ${point[1].toFixed(2)})`);
        });

    const levelEdges = (d: Pt[], r: number) =>
        d.slice(0, -1).map((_, j) => ({
            id: `de-${r}-${j}`,
            sourceId: `d-${r}-${j}`,
            targetId: `d-${r}-${j + 1}`,
            label: "",
            state: "comparing" as EntityState,
            directed: false,
        }));

    yield {
        stepNumber: step,
        entities: controlNodes(),
        edges: controlEdges(),
        description: `B-spline of degree ${p} with ${n} control points; clamped knot vector U = [${knots.join(", ")}].`,
        codeLineNumber: 0,
        layout: "point",
        meta: { degree: p, knots },
    };
    step += 1;

    const curvePoints: Pt[] = [];

    for (const u of samples) {
        const maxKnot = knots[n] ?? 1;
        const clampedU = Math.min(Math.max(u, knots[p] ?? 0), maxKnot);
        let k = p;
        for (let index = p; index < n; index += 1) {
            if ((knots[index] ?? 0) <= clampedU && clampedU < (knots[index + 1] ?? 1)) {
                k = index;
                break;
            }
            if (index === n - 1) {
                k = n - 1;
            }
        }

        yield {
            stepNumber: step,
            entities: controlNodes(),
            edges: controlEdges(),
            description: `u = ${u}: knot span k = ${k} because U[${k}] <= u < U[${k + 1}].`,
            codeLineNumber: 1,
            layout: "point",
            meta: { u, k },
        };
        step += 1;

        const d: Pt[] = [];
        for (let j = 0; j <= p; j += 1) {
            d[j] = [...(points[j + k - p] ?? [0, 0])] as Pt;
        }

        yield {
            stepNumber: step,
            entities: [...controlNodes(), ...levelNodes(d, 0)],
            edges: [...controlEdges(), ...levelEdges(d, 0)],
            description: `Copy d[j] = P[${k - p} + j] for j = 0..${p}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { u, k, d: d.map((point) => [...point]) },
        };
        step += 1;

        for (let r = 1; r <= p; r += 1) {
            yield {
                stepNumber: step,
                entities: [...controlNodes(), ...levelNodes(d, r)],
                edges: [...controlEdges(), ...levelEdges(d, r)],
                description: `Round r = ${r}: blend neighboring de Boor points.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { u, r },
            };
            step += 1;

            for (let j = p; j >= r; j -= 1) {
                yield {
                    stepNumber: step,
                    entities: [...controlNodes(), ...levelNodes(d, r, new Map<string, EntityState>([[`d-${r}-${j}`, "comparing"]]))],
                    edges: [...controlEdges(), ...levelEdges(d, r)],
                    description: `Update d[${j}] from d[${j - 1}] and d[${j}].`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: { u, r, j },
                };
                step += 1;

                const left = knots[j + k - p] ?? 0;
                const right = knots[j + 1 + k - r] ?? 1;
                const denominator = right - left;
                const alpha = Math.abs(denominator) < 1e-12 ? 0 : (clampedU - left) / denominator;
                yield {
                    stepNumber: step,
                    entities: [...controlNodes(), ...levelNodes(d, r, new Map<string, EntityState>([[`d-${r}-${j}`, "comparing"]]))],
                    edges: [...controlEdges(), ...levelEdges(d, r)],
                    description: `alpha = (${clampedU} - ${left}) / (${right} - ${left}) = ${alpha.toFixed(3)}.`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: { u, r, j, alpha },
                };
                step += 1;

                d[j] = lerp(d[j - 1] ?? [0, 0], d[j] ?? [0, 0], alpha);
                yield {
                    stepNumber: step,
                    entities: [...controlNodes(), ...levelNodes(d, r, new Map<string, EntityState>([[`d-${r}-${j}`, "comparing"]]))],
                    edges: [...controlEdges(), ...levelEdges(d, r)],
                    description: `d[${j}] <- (1 - alpha) * d[${j - 1}] + alpha * d[${j}].`,
                    codeLineNumber: 6,
                    layout: "point",
                    meta: { u, r, j, value: [...d[j]!] },
                };
                step += 1;
            }
        }

        const curvePoint = d[p] ?? [0, 0];
        curvePoints.push(curvePoint);
        yield {
            stepNumber: step,
            entities: [...controlNodes(), ...levelNodes(d, p, new Map<string, EntityState>([[`d-${p}-${p}`, "sorted"]]))],
            edges: [...controlEdges(), ...levelEdges(d, p)],
            description: `Curve point at u = ${u}: (${curvePoint[0].toFixed(3)}, ${curvePoint[1].toFixed(3)}).`,
            codeLineNumber: 7,
            layout: "point",
            meta: { u, point: [...curvePoint] },
        };
        step += 1;
    }

    const curveEdges = curvePoints.slice(0, -1).map((_, index) => ({
        id: `curve-${index}`,
        sourceId: `sample-${index}`,
        targetId: `sample-${index + 1}`,
        label: "",
        state: "path" as EntityState,
        directed: false,
    }));

    yield {
        stepNumber: step,
        entities: [
            ...controlNodes(),
            ...curvePoints.map((point, index) => node(`sample-${index}`, point, "sorted", `u${index}`)),
        ],
        edges: [...controlEdges(), ...curveEdges],
        description: `Sampled curve through ${curvePoints.length} parameter values.`,
        codeLineNumber: 8,
        layout: "point",
        meta: { samples: curvePoints.map((point) => [...point]) },
    };
}

const module: AlgorithmModule = {
    id: "de-boor-b-spline",
    name: "B-Spline Evaluation (de Boor)",
    category: "geometry",
    complexity: { time: "O(p^2)", space: "O(p)" },
    defaultInput: {
        points: DEFAULT_POINTS,
        degree: DEFAULT_DEGREE,
        knots: DEFAULT_KNOTS,
        samples: DEFAULT_SAMPLES,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given control points P, degree p, and a clamped knot vector U",
        "pick u and find span k with U[k] <= u < U[k+1]",
        "copy d[j] <- P[j + k - p] for j = 0..p",
        "for r from 1 to p:",
        "  for j from p down to r:",
        "    alpha <- (u - U[j+k-p]) / (U[j+1+k-r] - U[j+k-p])",
        "    d[j] <- (1 - alpha) * d[j-1] + alpha * d[j]",
        "point <- d[p] lies on the B-spline at u",
        "done: sampled points trace the curve",
    ],
    education: {
        intuition:
            "A B-spline is a smooth blend of control points, and de Boor's triangle computes that blend for one parameter value by repeatedly replacing pairs of neighboring intermediate points with a weighted average. The knot span decides which control points matter, and the weights come from where u falls between knots.",
        invariants: [
            "After round r, d[j] is the value of the spline of degree r on a shrinking window of control points.",
            "Every d[j] is an affine combination of the original control points.",
            "The knot span k never changes during one evaluation.",
        ],
        correctness:
            "The recurrence is exactly the Cox-de Boor basis recursion rewritten on point values. Each round lowers the degree by one while preserving the affine combination that represents the curve, so after p rounds d[p] is the degree-p curve point. Induction on r proves that each intermediate value equals the corresponding basis-weighted sum.",
        complexityRationale:
            "Round r performs p - r + 1 point blends, so the total is p(p+1)/2 blends, or O(p^2). Only one array of p+1 points is stored, giving O(p) space; the span search adds O(n) or O(log n) with binary search.",
        uses: [
            "CAD and font outlines with local control",
            "Animation curves and camera paths",
            "Approximating data without interpolating every sample",
        ],
        references: [
            "de Boor, A Practical Guide to Splines, 1978",
            "Piegl and Tiller, The NURBS Book, Chapter 2",
        ],
        workedExample:
            "For the control polygon (0,0), (1,3), (2,-1), (3,3), (4,0) with degree 3 and knots [0,0,0,0,0.5,1,1,1,1], evaluating at u = 0.5 uses span k = 4 and blends the last four control points; the result lies inside their convex hull.",
    },
};

export default module;
