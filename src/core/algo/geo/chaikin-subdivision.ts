/**
 * chaikin-subdivision.ts – Chaikin Corner-Cutting Subdivision
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chaikin's algorithm turns a polygon into a smoother one by cutting every
 * corner. For each edge (A, B) it keeps two points:
 *
 *   Q = (3/4)·A + (1/4)·B      (a quarter of the way from A)
 *   R = (1/4)·A + (3/4)·B      (three quarters of the way from A)
 *
 * and the next polygon is Q0, R0, Q1, R1, ... around the loop. Every vertex is
 * replaced by two points on its incident edges, so the vertex count doubles
 * each round and the polygon converges to a quadratic B-spline curve.

 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 2^r) for n vertices and r rounds
 *   Space: O(n · 2^r) for the refined polygon
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Current polygon vertices are P0, P1, ... .
 *   - The edge being cut is PINK (highlight).
 *   - Newly created vertices are YELLOW (comparing).
 *   - The refined loop is drawn with its edges.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every new point is a convex combination of two old points, so it lies on
 *     the old edge and inside the old convex hull.
 *   - The vertex count is exactly n · 2^r after r rounds.
 *   - The limit curve is C1 and depends only on the control polygon.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/**
 * Build the nodes and edges for one frame.
 *
 * @param poly The current polygon.
 * @param next The partially built next polygon.
 * @param activeEdge The edge being cut, or null.
 * @param fresh Indices of `next` created on this step.
 * @returns Nodes for both chains and their edges.
 */
function makeEntities(
    poly: Pt[],
    next: Pt[],
    activeEdge: number | null,
    fresh: number[],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    poly.forEach((point, index) => {
        const active =
            activeEdge !== null &&
            (index === activeEdge || index === (activeEdge + 1) % poly.length);
        entities.push({
            id: `cur-${index}`,
            type: "node" as const,
            label: `P${index}`,
            value: [point[0], point[1]],
            state: active ? "comparing" : "idle",
            x: point[0] * 30,
            y: -point[1] * 30,
            width: 0,
            height: 0,
            metadata: { chain: "current", index, x: point[0], y: point[1] },
        });
    });

    next.forEach((point, index) => {
        entities.push({
            id: `new-${index}`,
            type: "node" as const,
            label: `Q${index}`,
            value: [point[0], point[1]],
            state: fresh.includes(index) ? "comparing" : "visited",
            x: point[0] * 30,
            y: -point[1] * 30,
            width: 0,
            height: 0,
            metadata: { chain: "next", index, x: point[0], y: point[1] },
        });
    });

    for (let index = 0; index < poly.length; index += 1) {
        edges.push({
            id: `cur-e-${index}`,
            sourceId: `cur-${index}`,
            targetId: `cur-${(index + 1) % poly.length}`,
            label: "",
            state: activeEdge === index ? "highlight" : "idle",
            directed: false,
        });
    }
    for (let index = 0; index + 1 < next.length; index += 1) {
        edges.push({
            id: `new-e-${index}`,
            sourceId: `new-${index}`,
            targetId: `new-${index + 1}`,
            label: "",
            state: "path",
            directed: false,
        });
    }

    return { entities, edges };
}

/**
 * The Chaikin subdivision generator.
 *
 * @param input `{ points, iterations }` – the polygon and the number of rounds.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; iterations?: number } | null) ?? {};
    let poly: Pt[] = (task.points ?? [
        [0, 0],
        [6, 2],
        [8, 7],
        [2, 8],
        [-2, 4],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const iterations = Number.isFinite(task.iterations)
        ? Math.max(0, Math.min(4, Math.floor(Number(task.iterations))))
        : 3;

    let step = 0;
    const emit = (
        line: number,
        description: string,
        next: Pt[] = [],
        activeEdge: number | null = null,
        fresh: number[] = [],
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(poly, next, activeEdge, fresh);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: { iteration: 0, vertices: poly.length, answer: poly.length, ...extra },
        };
    };

    yield emit(0, `Start with a closed polygon of ${poly.length} vertices.`);

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield emit(1, `Round ${iteration}: refine the polygon.`, [], null, [], { iteration });
        let next: Pt[] = [];
        yield emit(2, `Allocate the refined vertex list for round ${iteration}.`, next, null, [], {
            iteration,
        });

        for (let index = 0; index < poly.length; index += 1) {
            const a = poly[index] as Pt;
            const b = poly[(index + 1) % poly.length] as Pt;
            yield emit(
                3,
                `Cut edge P${index} → P${(index + 1) % poly.length}.`,
                next,
                index,
                [],
                { iteration, edge: index },
            );

            const q: Pt = [0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]];
            const r: Pt = [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]];
            next.push(q, r);
            yield emit(
                4,
                `Add Q = (${q[0].toFixed(2)}, ${q[1].toFixed(2)}) and R = (${r[0].toFixed(2)}, ${r[1].toFixed(2)}).`,
                next,
                null,
                [next.length - 2, next.length - 1],
                { iteration, edge: index },
            );
        }

        poly = next;
        next = [];
        yield emit(5, `Round ${iteration} done: ${poly.length} vertices.`, [], null, [], {
            iteration,
        });
    }

    yield emit(6, `Answer: the polygon now has ${poly.length} vertices after ${iterations} round(s).`, [], null, [], {
        iteration: iterations,
        answer: poly.length,
    });
}

/** The Chaikin subdivision module, registered with the engine. */
const module: AlgorithmModule = {
    id: "chaikin-subdivision",
    name: "Chaikin Subdivision",
    category: "geometry",
    complexity: { time: "O(n·2^r)", space: "O(n·2^r)" },
    defaultInput: {
        points: [
            [0, 0],
            [6, 2],
            [8, 7],
            [2, 8],
            [-2, 4],
        ],
        iterations: 3,
    },
    visualType: "point",
    run,
    pseudocode: [
        "set P <- input polygon with n vertices",
        "for iteration from 1 to r",
        "allocate Q <- empty",
        "for each edge (A, B) of P",
        "append A + (B - A)/4 and A + 3(B - A)/4 to Q",
        "P <- Q, doubling the vertex count",
        "answer <- P, a smoother polygon after r rounds",
    ],
    education: {
        intuition:
            "Corner cutting replaces each sharp vertex by two points closer to the middle of its incident edges. Repeating the cut smooths the outline: sharp features disappear quickly and the polygon settles toward a smooth curve that stays inside the original shape.",
        invariants: [
            "Every point of Q lies on an edge of P.",
            "Q is contained in the convex hull of P.",
            "The number of vertices doubles each round.",
        ],
        correctness:
            "Each pair Q, R is a convex combination of adjacent vertices, so the new polygon lies on the old edges and inside the old hull. As the rounds repeat, the polygon is refined on a nested set of segments and converges to the quadratic B-spline whose control points are the original vertices. The convergence is a standard subdivision result; the important discrete fact, which the test checks, is that every generated point is the exact quarter-point combination of its two parents.",
        complexityRationale:
            "Round j has n·2^(j-1) edges and creates two points each, so the total work is n(1 + 2 + ... + 2^(r-1))·2 = O(n·2^r). The final polygon stores n·2^r points, which dominates the space.",
        uses: [
            "Smoothing polylines and polygon outlines in graphics",
            "Generating smooth curves from coarse control polygons",
            "A first example of a subdivision surface scheme",
        ],
        references: [
            "Chaikin, G., 'An algorithm for high-speed curve generation', Computer Graphics and Image Processing 3(4), 1974",
            "Farin, G., Curves and Surfaces for CAGD: A Practical Guide, Morgan Kaufmann",
            "Warren, J. and Weimer, H., Subdivision Methods for Geometric Design, Morgan Kaufmann",
        ],
        workedExample:
            "For the square (0,0), (4,0), (4,4), (0,4), the first round cuts each edge: Q0 = (1,0), R0 = (3,0), Q1 = (4,1), R1 = (4,3), Q2 = (3,4), R2 = (1,4), Q3 = (0,3), R3 = (0,1). The eight points form an octagon with all corners clipped, and a second round clips the new corners again.",
    },
};

export default module;
