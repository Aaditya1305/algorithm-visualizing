/**
 * yao-graph.ts – Yao graph (cone-based geometric spanner)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Around every point, split the plane into k equal-angle cones. Inside each
 * cone keep only the closest other point and add that pair as an undirected
 * edge. The union over all points and cones is the Yao graph. Because a long
 * edge can only survive if no shorter edge lies in the same cone, the graph
 * stays sparse while preserving short connections, which makes it a geometric
 * spanner for k >= 6.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – every ordered pair is bucketed once
 *   Space: O(n + m) for the points and the m kept edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The point whose cones are being processed is YELLOW (comparing).
 *   - The nearest partner in a cone is CYAN (highlight).
 *   - Accepted edges are GREEN once the graph is finished.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every edge is the nearest neighbor of one endpoint inside some cone.
 *   - Edges are undirected, so a pair discovered twice appears once.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function dist2(a: Pt, b: Pt): number {
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    return dx * dx + dy * dy;
}

function coneIndex(from: Pt, to: Pt, k: number): number {
    const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
    const normalized = angle < 0 ? angle + 2 * Math.PI : angle;
    return Math.min(k - 1, Math.floor((normalized / (2 * Math.PI)) * k));
}

function pairKey(a: number, b: number): string {
    return `${Math.min(a, b)}-${Math.max(a, b)}`;
}

function pointNodes(points: Pt[], states: Map<number, EntityState>): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `p-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: states.get(index) ?? "unvisited",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function edgeEntities(pairs: Array<[number, number]>, newest: string | null): VisualEdge[] {
    return pairs.map(([a, b]) => ({
        id: `e-${pairKey(a, b)}`,
        sourceId: `p-${a}`,
        targetId: `p-${b}`,
        label: "",
        state: pairKey(a, b) === newest ? "highlight" : "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; cones?: number } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [4, 0],
        [2, 3],
        [5, 4],
        [1, 5],
        [6, 1],
        [3, 6],
        [7, 5],
    ];
    const k = Math.min(Math.max(Math.floor(task.cones ?? 6), 2), 12);
    let step = 0;
    const pairs: Array<[number, number]> = [];
    const seen = new Set<string>();

    const snapshot = (
        active: number,
        partner: number,
        newest: string | null,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string>,
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        if (active >= 0) states.set(active, "comparing");
        if (partner >= 0 && partner !== active) states.set(partner, "highlight");
        return {
            stepNumber: step++,
            entities: pointNodes(points, states),
            edges: edgeEntities(pairs, newest),
            description,
            codeLineNumber,
            layout: "point",
            meta: { ...meta, edges: pairs.length, cones: k },
        };
    };

    yield snapshot(-1, -1, null, `${points.length} points; each will be split into ${k} cones.`, 0, {});

    for (let i = 0; i < points.length; i += 1) {
        const p = points[i] as Pt;
        yield snapshot(i, -1, null, `Process point ${i} at (${p[0]}, ${p[1]}).`, 1, { point: i });

        yield snapshot(
            i,
            -1,
            null,
            `Split the directions around point ${i} into ${k} cones of ${(360 / k).toFixed(1)} degrees.`,
            2,
            { point: i },
        );

        for (let cone = 0; cone < k; cone += 1) {
            const candidates: number[] = [];
            for (let j = 0; j < points.length; j += 1) {
                if (j !== i && coneIndex(p, points[j] as Pt, k) === cone) candidates.push(j);
            }
            if (candidates.length === 0) continue;

            yield snapshot(
                i,
                -1,
                null,
                `Cone ${cone} of point ${i} holds ${candidates.length} candidate(s): ${candidates.join(", ")}.`,
                3,
                { point: i, cone, candidates: candidates.length },
            );

            let best = candidates[0] as number;
            for (const j of candidates) {
                if (dist2(p, points[j] as Pt) < dist2(p, points[best] as Pt)) best = j;
            }
            yield snapshot(
                i,
                best,
                null,
                `Nearest in cone ${cone} is point ${best} at distance ${Math.sqrt(dist2(p, points[best] as Pt)).toFixed(2)}.`,
                4,
                { point: i, cone, best },
            );

            const key = pairKey(i, best);
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push([i, best]);
                yield snapshot(
                    i,
                    best,
                    key,
                    `Add edge ${key}; the graph now has ${pairs.length} edge(s).`,
                    5,
                    { point: i, cone, best },
                );
            }
        }
    }

    yield snapshot(
        -1,
        -1,
        null,
        `Yao graph complete with ${pairs.length} undirected edge(s).`,
        6,
        { edges: pairs.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A cone restricts attention to one slice of directions, so the closest point in that slice is the only short connection that slice can offer. Keeping just those nearest partners removes almost every long edge while preserving a short path between any two points, which is exactly what a spanner needs.",
        invariants: [
            "Every accepted edge is the minimum-distance pair inside some cone at one of its endpoints.",
            "No two points in the same cone of the same endpoint both keep an edge to that endpoint.",
            "The edge set is undirected and contains no duplicate pairs.",
        ],
        correctness:
            "For each point and cone the algorithm keeps the unique nearest candidate (ties broken by the smaller index), so the final edge set is precisely the union of all cone-nearest pairs; there is nothing else to add and nothing kept that is not such a pair. The spanner property follows from the cone angle: any edge omitted from a cone is no shorter than the kept edge in the same cone, so a path through kept edges is at most a constant factor longer than the direct edge.",
        complexityRationale:
            "Each of the n points examines the other n - 1 points exactly once while filling its cones, so the pair work is O(n^2). The graph stores at most n*k edges, and k is bounded by a constant, giving O(n) edge memory.",
        uses: [
            "Building sparse proximity graphs for wireless routing",
            "Accelerating nearest-neighbor and motion-planning queries",
            "Constructing spanners for mesh and network layout",
        ],
        references: [
            "Yao, On Constructing Minimum Spanning Trees in k-Dimensional Spaces, SIAM J. Computing (1982)",
            "Bose et al., Proximity Graphs: E, G, D, R, Y, Theta, Handbook of Computational Geometry",
        ],
        workedExample:
            "With four points at the corners of a unit square and k = 4, each point has one other point per cone, so all six pairs are the nearest in some cone and the Yao graph is the complete graph. Increasing k to 8 splits the diagonals into separate cones but still keeps every pair for this tiny set.",
    },
    id: "yao-graph",
    name: "Yao Graph",
    category: "geometry",
    complexity: { time: "O(n^2)", space: "O(n + m)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [2, 3],
            [5, 4],
            [1, 5],
            [6, 1],
            [3, 6],
            [7, 5],
        ],
        cones: 6,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start: given n points and a cone count k",
        "for each point p",
        "split the directions around p into k equal-angle cones",
        "for each cone, collect the other points q that fall inside it",
        "keep the q with the smallest Euclidean distance to p",
        "add the undirected edge p-q to the graph",
        "done: the union of all cone-nearest edges is the Yao graph",
    ],
};

export default module;
