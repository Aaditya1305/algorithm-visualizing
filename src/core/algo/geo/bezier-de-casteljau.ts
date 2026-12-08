/**
 * bezier-de-casteljau.ts – Bézier Curve by de Casteljau's Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Bézier curve of degree n is defined by control points P0..Pn. De
 * Casteljau evaluates it at a parameter t by repeated linear interpolation:
 *
 *   level 0: P0, P1, ..., Pn
 *   level k: Q_i = (1 - t) · Q_{i-1}^{k-1} + t · Q_i^{k-1}
 *
 * After n levels a single point remains, and that point lies on the curve.
 * The intermediate levels form the classic de Casteljau triangle; the edge
 * being split at each step is a tangent of the curve at the final point.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²)
 *   Space: O(n²) for the triangle (O(n) for one level)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Control points are nodes labelled P0..Pn.
 *   - Each level is a polyline of nodes joined by edges.
 *   - The edge being interpolated is PINK (highlight).
 *   - The freshly computed point is YELLOW (comparing).
 *   - The final curve point is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - At t = 0 the result is P0; at t = 1 it is Pn.
 *   - For t in [0, 1] the point stays inside the convex hull of the controls.
 *   - The construction is numerically stable: it is a convex combination.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Linear interpolation between two points. */
function lerp(a: Pt, b: Pt, t: number): Pt {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/**
 * Build node and edge entities for every level computed so far.
 *
 * @param levels The de Casteljau triangle (last level may be partial).
 * @param states Optional `level,index` → state overrides.
 * @param highlightEdge Optional edge `level,index` to mark as the active split.
 * @returns Nodes for every point and edges within each level.
 */
function makeEntities(
    levels: Pt[][],
    states: Map<string, "comparing" | "highlight" | "active" | "sorted" | "idle" | "visited"> = new Map(),
    highlightEdge: string | null = null,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];

    for (let level = 0; level < levels.length; level += 1) {
        const points = levels[level] ?? [];
        for (let index = 0; index < points.length; index += 1) {
            const [x, y] = points[index] as Pt;
            entities.push({
                id: `p-${level}-${index}`,
                type: "node" as const,
                label: level === 0 ? `P${index}` : `${level}:${index}`,
                value: [x, y],
                state: states.get(`${level},${index}`) ?? (level === 0 ? "idle" : "visited"),
                x: x * 40,
                y: -y * 40,
                width: 0,
                height: 0,
                metadata: { level, index },
            });
        }
        for (let index = 0; index + 1 < points.length; index += 1) {
            edges.push({
                id: `e-${level}-${index}`,
                sourceId: `p-${level}-${index}`,
                targetId: `p-${level}-${index + 1}`,
                label: "",
                state: highlightEdge === `${level},${index}` ? "highlight" : "idle",
                directed: false,
            });
        }
    }

    return { entities, edges };
}

/**
 * The de Casteljau generator.
 *
 * @param input `{ control, t }` – control points and curve parameter.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { control?: Pt[]; t?: number } | null) ?? {};
    const control: Pt[] = (task.control ?? [
        [0, 0],
        [2, 6],
        [6, 6],
        [8, 0],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const t = Number.isFinite(task.t) ? (task.t as number) : 0.5;
    let step = 0;

    if (control.length === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "No control points – there is no curve to evaluate.",
            codeLineNumber: 6,
            layout: "point",
            meta: { points: 0 },
        };
        return;
    }

    const levels: Pt[][] = [control.map((p) => [p[0], p[1]] as Pt)];

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<string, "comparing" | "highlight" | "active" | "sorted" | "idle" | "visited"> = new Map(),
        highlightEdge: string | null = null,
        meta: Record<string, number | string | number[]> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(levels, states, highlightEdge);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { t, levels: levels.length, ...meta },
        };
    };

    yield emit(`Evaluate a Bézier curve with ${control.length} control points at t = ${t}.`, 0, new Map(), null, {
        points: control.length,
    });
    yield emit("Level 0 is the control polygon; each level interpolates the previous one.", 1);

    for (let level = 1; level < control.length; level += 1) {
        yield emit(`Start level ${level}.`, 2, new Map(), null, { level });
        const previous = levels[level - 1] ?? [];
        const current: Pt[] = [];
        levels.push(current);

        for (let i = 0; i + 1 < previous.length; i += 1) {
            const a = previous[i] as Pt;
            const b = previous[i + 1] as Pt;

            yield emit(
                `Split the edge from (${a[0]}, ${a[1]}) to (${b[0]}, ${b[1]}).`,
                3,
                new Map([
                    [`${level - 1},${i}`, "highlight"],
                    [`${level - 1},${i + 1}`, "highlight"],
                ]),
                `${level - 1},${i}`,
                { level, pair: i },
            );

            const q = lerp(a, b, t);
            current.push(q);
            yield emit(
                `Q = (1 - t)·A + t·B = (${q[0].toFixed(3)}, ${q[1].toFixed(3)}).`,
                4,
                new Map([[`${level},${i}`, "comparing"]]),
                null,
                { level, pair: i, x: Number(q[0].toFixed(6)), y: Number(q[1].toFixed(6)) },
            );
        }

        yield emit(`Level ${level} complete with ${current.length} point${current.length === 1 ? "" : "s"}.`, 5, new Map(), null, {
            level,
        });
    }

    const result = levels[levels.length - 1]?.[0] ?? [0, 0];
    yield emit(
        `Curve point at t = ${t}: (${result[0].toFixed(4)}, ${result[1].toFixed(4)}).`,
        6,
        new Map([[`${levels.length - 1},0`, "sorted"]]),
        null,
        { x: Number(result[0].toFixed(6)), y: Number(result[1].toFixed(6)) },
    );
}

/** The de Casteljau module, registered with the engine. */
const module: AlgorithmModule = {
    id: "bezier-de-casteljau",
    name: "Bézier Curve (de Casteljau)",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n²)" },
    defaultInput: {
        control: [
            [0, 0],
            [2, 6],
            [6, 6],
            [8, 0],
        ],
        t: 0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "given control points P0..Pn and parameter t",
        "copy the control points into level 0",
        "for each level from 1 to n",
        "for each adjacent pair A, B in the previous level",
        "Q <- (1 - t) * A + t * B",
        "replace the level with the list of Q points",
        "answer <- the single remaining point, a point on the Bézier curve",
    ],
    education: {
        intuition:
            "Repeatedly cut each segment of the control polygon at the same ratio t. One segment becomes one point, the next level has one fewer point, and after n levels only the curve point remains. The intermediate points trace the tangent construction, which is why the algorithm is both a definition and a stable evaluator.",
        invariants: [
            "Every point of level k is a convex combination (for t in [0,1]) of points of level k-1.",
            "Level k has n - k + 1 points.",
            "The final point equals the Bernstein polynomial Σ B_{i,n}(t) P_i.",
        ],
        correctness:
            "De Casteljau's recurrence is exactly the Bernstein recurrence written locally: each interpolation step applies the identity B_{i,n}(t) = (1-t) B_{i,n-1}(t) + t B_{i-1,n-1}(t). Unrolling from the control points produces the Bernstein sum, so the last point is the curve value at t. For t in [0,1] every step is a convex combination, so the computation is numerically stable.",
        complexityRationale:
            "Level k has n - k + 1 points and each is one interpolation, so the triangle holds O(n²) points and costs O(n²) arithmetic operations. Only the previous level is needed to advance, giving O(n) space for the computation; the visualization keeps the triangle.",
        uses: [
            "Rendering and evaluating Bézier curves in vector graphics",
            "Subdividing curves for adaptive tessellation",
            "Converting control polygons to curve points in font engines",
        ],
        references: [
            "Farin, Curves and Surfaces for CAGD: A Practical Guide, Morgan Kaufmann",
            "Foley, van Dam, Feiner, and Hughes, Computer Graphics: Principles and Practice",
            "de Casteljau, 'Outillage méthodes calcul', André Citroën Automobiles, 1959",
        ],
        workedExample:
            "For controls (0,0), (2,6), (6,6), (8,0) at t = 0.5: level 1 is (1,3), (4,6), (7,3); level 2 is (2.5,4.5), (5.5,4.5); level 3 is (4,4.5). The curve point is (4, 4.5), matching the Bernstein sum 0.125·P0 + 0.375·P1 + 0.375·P2 + 0.125·P3.",
    },
};

export default module;
