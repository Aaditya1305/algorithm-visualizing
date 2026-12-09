/**
 * catmull-rom-spline.ts – Catmull-Rom Spline
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Catmull-Rom is a local cubic interpolating spline: the curve passes through
 * every control point, and each segment between P1 and P2 is shaped by its two
 * neighbors P0 and P3. With the standard tension 1/2 the segment is
 *
 *   p(t) = 1/2 * ( 2P1
 *                + (-P0 + P2) t
 *                + (2P0 - 5P1 + 4P2 - P3) t^2
 *                + (-P0 + 3P1 - 3P2 + P3) t^3 )
 *
 * for t in [0, 1). Endpoints duplicate the first and last control points.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * samples) for n control points
 *   Space: O(n * samples)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Control points and the control polygon are GRAY (idle).
 *   - The segment being evaluated is YELLOW (comparing).
 *   - Sampled curve points are GREEN (path).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

const DEFAULT_POINTS: Pt[] = [
    [0, 0],
    [1, 3],
    [3, 3],
    [4, 0],
    [5, 2],
];
const SAMPLES = 4;

function node(id: string, point: Pt, state: EntityState, label: string): VisualEntity {
    return {
        id,
        type: "node",
        label,
        value: [point[0], point[1]],
        state,
        x: point[0] * 60,
        y: -point[1] * 60,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const points = task.points ?? DEFAULT_POINTS;
    const n = points.length;
    let step = 0;

    const controlNodes = (states: Map<number, EntityState> = new Map()): VisualEntity[] =>
        points.map((point, index) => node(`c-${index}`, point, states.get(index) ?? "idle", `P${index}`));

    const controlEdges = (segment: number) =>
        points.slice(0, -1).map((_, index) => ({
            id: `ce-${index}`,
            sourceId: `c-${index}`,
            targetId: `c-${index + 1}`,
            label: "",
            state: index === segment ? ("comparing" as EntityState) : ("idle" as EntityState),
            directed: false,
        }));

    yield {
        stepNumber: step,
        entities: controlNodes(),
        edges: controlEdges(-1),
        description: `Catmull-Rom spline through ${n} control points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { count: n },
    };
    step += 1;

    const sampled: Array<{ id: string; point: Pt }> = [];

    const curveEdges = (): ReturnType<typeof controlEdges> => {
        const edges = [];
        for (let index = 0; index + 1 < sampled.length; index += 1) {
            edges.push({
                id: `curve-${index}`,
                sourceId: sampled[index]?.id ?? "",
                targetId: sampled[index + 1]?.id ?? "",
                label: "",
                state: "path" as EntityState,
                directed: false,
            });
        }
        return edges;
    };

    const sampledNodes = (): VisualEntity[] =>
        sampled.map((entry, index) => node(entry.id, entry.point, "sorted", String(index)));

    for (let segment = 0; segment + 1 < n; segment += 1) {
        const p0 = points[Math.max(0, segment - 1)] ?? [0, 0];
        const p1 = points[segment] ?? [0, 0];
        const p2 = points[segment + 1] ?? [0, 0];
        const p3 = points[Math.min(n - 1, segment + 2)] ?? [0, 0];

        yield {
            stepNumber: step,
            entities: [...controlNodes(new Map<number, EntityState>([[segment, "comparing"], [segment + 1, "comparing"]])), ...sampledNodes()],
            edges: [...controlEdges(segment), ...curveEdges()],
            description: `Segment ${segment}: between P${segment} and P${segment + 1}, shaped by neighbors.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { segment },
        };
        step += 1;

        for (let sample = 0; sample < SAMPLES; sample += 1) {
            const t = sample / SAMPLES;
            yield {
                stepNumber: step,
                entities: [...controlNodes(new Map<number, EntityState>([[segment, "comparing"], [segment + 1, "comparing"]])), ...sampledNodes()],
                edges: [...controlEdges(segment), ...curveEdges()],
                description: `Sample t = ${t.toFixed(3)} on segment ${segment}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { segment, t },
            };
            step += 1;

            const t2 = t * t;
            const t3 = t2 * t;
            yield {
                stepNumber: step,
                entities: [...controlNodes(new Map<number, EntityState>([[segment, "comparing"], [segment + 1, "comparing"]])), ...sampledNodes()],
                edges: [...controlEdges(segment), ...curveEdges()],
                description: `Powers: t^2 = ${t2.toFixed(3)}, t^3 = ${t3.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { segment, t, t2, t3 },
            };
            step += 1;

            const x =
                0.5 *
                (2 * p1[0] +
                    (-p0[0] + p2[0]) * t +
                    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
                    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
            yield {
                stepNumber: step,
                entities: [...controlNodes(new Map<number, EntityState>([[segment, "comparing"], [segment + 1, "comparing"]])), ...sampledNodes()],
                edges: [...controlEdges(segment), ...curveEdges()],
                description: `x = ${x.toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { segment, t, x },
            };
            step += 1;

            const y =
                0.5 *
                (2 * p1[1] +
                    (-p0[1] + p2[1]) * t +
                    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
                    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
            const id = `s-${segment}-${sample}`;
            sampled.push({ id, point: [x, y] });
            yield {
                stepNumber: step,
                entities: [
                    ...controlNodes(new Map<number, EntityState>([[segment, "comparing"], [segment + 1, "comparing"]])),
                    ...sampledNodes(),
                ],
                edges: [...controlEdges(segment), ...curveEdges()],
                description: `y = ${y.toFixed(3)}; append (${x.toFixed(2)}, ${y.toFixed(2)}).`,
                codeLineNumber: 5,
                layout: "point",
                meta: { segment, t, point: [x, y] },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: [...controlNodes(), ...sampledNodes()],
            edges: [...controlEdges(-1), ...curveEdges()],
            description: `Join segment ${segment} to the next one.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { segment, sampled: sampled.length },
        };
        step += 1;
    }

    const last = points[n - 1] ?? [0, 0];
    sampled.push({ id: "s-final", point: last });
    yield {
        stepNumber: step,
        entities: [...controlNodes(), ...sampledNodes()],
        edges: [...controlEdges(-1), ...curveEdges()],
        description: `Interpolating polyline through all ${n} control points.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { sampled: sampled.length },
    };
}

const module: AlgorithmModule = {
    id: "catmull-rom-spline",
    name: "Catmull-Rom Spline",
    category: "geometry",
    complexity: { time: "O(n · samples)", space: "O(n · samples)" },
    defaultInput: { points: DEFAULT_POINTS },
    visualType: "graph",
    run,
    pseudocode: [
        "given control points P0..Pn-1",
        "for each segment between P1 and P2 with neighbors P0 and P3:",
        "  for sample t in [0, 1):",
        "    t2 <- t * t, t3 <- t2 * t",
        "    x <- 0.5 * (2P1x + (-P0x + P2x)t + (2P0x - 5P1x + 4P2x - P3x)t2 + (-P0x + 3P1x - 3P2x + P3x)t3)",
        "    y <- the same formula with y coordinates",
        "  connect sampled points to the next segment",
        "done: the sampled polyline interpolates every control point",
    ],
    education: {
        intuition:
            "Catmull-Rom trades global smoothness for locality: each segment is a cubic that starts and ends at consecutive control points, and its tangents come from the neighboring points. Moving one control point changes only the adjacent segments.",
        invariants: [
            "At t = 0 the formula returns P1, and at t = 1 it returns P2.",
            "The tangent at P1 is proportional to P2 - P0.",
            "Each segment depends on exactly four control points.",
        ],
        correctness:
            "The cubic Hermite form interpolates the endpoints and matches the prescribed tangents; expanding it gives the stated polynomial. Because every segment shares its endpoint and tangent with the next, the concatenation is C1 continuous. Inducting over segments shows the whole curve passes through every control point.",
        complexityRationale:
            "Each of the n-1 segments is evaluated at a fixed number of samples with constant work per sample, giving O(n * samples) time and space for the stored polyline.",
        uses: [
            "Camera paths and keyframe animation",
            "Smooth trajectories through waypoints",
            "Interpolating curves in graphics and game engines",
        ],
        references: [
            "Catmull and Rom, A Class of Local Interpolating Splines, 1974",
            "Bartels, Beatty, and Barsky, An Introduction to Splines for Use in Computer Graphics, 1987",
        ],
        workedExample:
            "For points (0,0), (1,3), (3,3), the first segment uses P0 = (0,0) duplicated, P1 = (0,0), P2 = (1,3), and P3 = (3,3); at t = 0 it returns (0,0) and at t = 1 it reaches (1,3).",
    },
};

export default module;
