/**
 * planar-min-cut-duality.ts – Minimum Cut in a Planar Graph via the Dual
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a connected plane graph with positive edge weights, every cut in the
 * primal graph corresponds to a cycle in the dual graph, and the cut's weight
 * is the cycle's weight. So the minimum cut equals the shortest cycle of the
 * dual. This module builds the dual from a rotation system (the cyclic order
 * of neighbors at each vertex), then finds the shortest cycle by removing each
 * dual edge in turn and running Dijkstra between its endpoints.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(F · (E log F)) – one shortest-path search per dual edge
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Faces of the embedding are the dual vertices.
 *   - The excluded dual edge is RED (error).
 *   - The Dijkstra frontier is BLUE (active), settled faces GREEN (sorted).
 *   - The best dual cycle is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Each directed half-edge belongs to exactly one face.
 *   - The number of faces is E − V + 2 by Euler's formula.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type PrimalEdge = [string, string, number];

interface PlanarTask {
    vertices?: string[];
    edges?: PrimalEdge[];
    rotation?: Record<string, string[]>;
}

interface DualEdge {
    id: string;
    a: number;
    b: number;
    w: number;
    primal: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PlanarTask | null) ?? {};
    const vertices = task.vertices ?? ["O", "A", "B", "C", "D"];
    const edgeList: PrimalEdge[] = task.edges ?? [
        ["O", "A", 1],
        ["O", "B", 1],
        ["O", "C", 1],
        ["O", "D", 1],
        ["A", "B", 1],
        ["B", "C", 1],
        ["C", "D", 1],
        ["D", "A", 1],
    ];
    const rotation: Record<string, string[]> = task.rotation ?? {
        O: ["A", "D", "C", "B"],
        A: ["D", "O", "B"],
        B: ["A", "O", "C"],
        C: ["B", "O", "D"],
        D: ["C", "O", "A"],
    };

    const primalNodes: VisualEntity[] = vertices.map((label) => ({
        id: `p-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const primalEdges: VisualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `pe-${index}`,
        sourceId: `p-${u}`,
        targetId: `p-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    const halfFace = new Map<string, number>();
    let faceCount = 0;
    for (const [u, v] of edgeList) {
        for (const [from, to] of [
            [u, v],
            [v, u],
        ] as Array<[string, string]>) {
            const start = `${from}|${to}`;
            if (halfFace.has(start)) {
                continue;
            }
            let current = start;
            let guard = 0;
            while (!halfFace.has(current) && guard < edgeList.length * 4 + 8) {
                guard += 1;
                halfFace.set(current, faceCount);
                const [a, b] = current.split("|") as [string, string];
                const ring = rotation[b] ?? [];
                const at = ring.indexOf(a);
                const prev = ring.length > 0 ? ring[(at - 1 + ring.length) % ring.length] : a;
                current = `${b}|${prev}`;
            }
            faceCount += 1;
        }
    }

    const dualEdges: DualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `de-${index}`,
        a: halfFace.get(`${u}|${v}`) ?? 0,
        b: halfFace.get(`${v}|${u}`) ?? 0,
        w,
        primal: index,
    }));
    const incidence: number[][] = Array.from({ length: faceCount }, () => []);
    dualEdges.forEach((edge, index) => {
        incidence[edge.a]?.push(index);
        if (edge.b !== edge.a) {
            incidence[edge.b]?.push(index);
        }
    });

    const faceNodes: VisualEntity[] = Array.from({ length: faceCount }, (_, face) => ({
        id: `f-${face}`,
        type: "node",
        label: `f${face}`,
        value: face,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { face },
    }));

    let step = 0;
    let bestCut = Infinity;
    let bestCycle: number[] = [];

    const primalFrame = (description: string, line: number): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: primalNodes.map((n) => ({ ...n })),
            edges: primalEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: { vertices: vertices.length, edges: edgeList.length },
        };
        step += 1;
        return frame;
    };

    const dualFrame = (
        description: string,
        line: number,
        options: {
            showEdges?: boolean;
            excluded?: number | null;
            settled?: Set<number>;
            pathEdges?: number[];
            activeFace?: number | null;
            extra?: Record<string, MetaValue>;
        } = {},
    ): VisualFrame => {
        const {
            showEdges = true,
            excluded = null,
            settled = new Set<number>(),
            pathEdges = [],
            activeFace = null,
            extra = {},
        } = options;
        const pathFaces = new Set<number>();
        for (const index of pathEdges) {
            const edge = dualEdges[index];
            if (edge) {
                pathFaces.add(edge.a);
                pathFaces.add(edge.b);
            }
        }
        const entities: VisualEntity[] = faceNodes.map((node) => {
            const face = Number(node.metadata.face);
            let state: EntityState = "unvisited";
            if (activeFace === face) {
                state = "comparing";
            } else if (pathFaces.has(face)) {
                state = "path";
            } else if (settled.has(face)) {
                state = "sorted";
            }
            return { ...node, state };
        });
        const edges: VisualEdge[] = !showEdges
            ? []
            : dualEdges.map((edge, index) => {
                  let state: EntityState = "idle";
                  if (index === excluded) {
                      state = "error";
                  } else if (pathEdges.includes(index)) {
                      state = "path";
                  } else if (activeFace !== null && (edge.a === activeFace || edge.b === activeFace)) {
                      state = "active";
                  }
                  return {
                      id: edge.id,
                      sourceId: `f-${edge.a}`,
                      targetId: `f-${edge.b}`,
                      label: String(edge.w),
                      state,
                      directed: false,
                  };
              });
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                faces: faceCount,
                dualEdges: dualEdges.length,
                bestCut: Number.isFinite(bestCut) ? bestCut : -1,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield primalFrame(
        `Planar graph with ${vertices.length} vertices and ${edgeList.length} edges – derive its faces from the rotation system.`,
        0,
    );

    yield dualFrame(
        `Half-edge walk closed ${faceCount} face(s); Euler check E − V + 2 = ${edgeList.length} − ${vertices.length} + 2.`,
        1,
        { showEdges: false, extra: { eulerFaces: edgeList.length - vertices.length + 2 } },
    );

    yield dualFrame(
        `Dual graph: ${faceCount} faces as vertices, ${dualEdges.length} dual edges carrying the primal weights.`,
        2,
    );

    const settleOrder = (start: number, goal: number, excluded: number): {
        dist: Map<number, number>;
        prev: Map<number, { from: number; edge: number }>;
        order: number[];
        relaxations: Array<{ face: number; from: number; edge: number; distance: number }>;
    } => {
        const dist = new Map<number, number>([[start, 0]]);
        const prev = new Map<number, { from: number; edge: number }>();
        const done = new Set<number>();
        const order: number[] = [];
        const relaxations: Array<{ face: number; from: number; edge: number; distance: number }> = [];
        while (true) {
            let u: number | null = null;
            let best = Infinity;
            for (const [face, d] of dist) {
                if (!done.has(face) && (d < best || (d === best && (u === null || face < u)))) {
                    best = d;
                    u = face;
                }
            }
            if (u === null) {
                break;
            }
            done.add(u);
            order.push(u);
            if (u === goal) {
                break;
            }
            for (const index of incidence[u] ?? []) {
                if (index === excluded) {
                    continue;
                }
                const edge = dualEdges[index];
                if (!edge) {
                    continue;
                }
                const other = edge.a === u ? edge.b : edge.a;
                const candidate = best + edge.w;
                if (candidate < (dist.get(other) ?? Infinity)) {
                    dist.set(other, candidate);
                    prev.set(other, { from: u, edge: index });
                    relaxations.push({ face: other, from: u, edge: index, distance: candidate });
                }
            }
        }
        return { dist, prev, order, relaxations };
    };

    for (let k = 0; k < dualEdges.length; k += 1) {
        const edge = dualEdges[k] as DualEdge;
        yield dualFrame(
            `Exclude dual edge ${edge.id} (${edge.a}–${edge.b}, weight ${edge.w}) and search the remaining graph.`,
            3,
            { excluded: k, extra: { excluded: k } },
        );

        const { dist, prev, order, relaxations } = settleOrder(edge.a, edge.b, k);

        const settled = new Set<number>();
        for (const face of order) {
            settled.add(face);
            yield dualFrame(
                `Settle face ${face} at distance ${dist.get(face)} from face ${edge.a}.`,
                4,
                {
                    excluded: k,
                    settled: new Set(settled),
                    activeFace: face,
                    extra: { settled: face, distance: dist.get(face) ?? 0 },
                },
            );
        }
        for (const relaxation of relaxations) {
            settled.add(relaxation.from);
            yield dualFrame(
                `Relax ${relaxation.from} → ${relaxation.face}: distance ${relaxation.distance}.`,
                4,
                {
                    excluded: k,
                    settled: new Set(settled),
                    activeFace: relaxation.face,
                    extra: { relaxed: relaxation.face, distance: relaxation.distance },
                },
            );
        }

        const reach = dist.get(edge.b);
        if (reach === undefined || !Number.isFinite(reach)) {
            continue;
        }
        const candidate = edge.w + reach;

        // Rebuild the path from the target back to the source.
        const pathEdges: number[] = [];
        let cursor = edge.b;
        let guard = 0;
        while (cursor !== edge.a && guard < faceCount + 1) {
            guard += 1;
            const step = prev.get(cursor);
            if (!step) {
                break;
            }
            pathEdges.push(step.edge);
            cursor = step.from;
        }
        pathEdges.reverse();

        yield dualFrame(
            `Candidate cycle through ${edge.id}: ${edge.w} + ${reach} = ${candidate}.`,
            5,
            {
                excluded: k,
                settled: new Set(settled),
                pathEdges,
                extra: { candidate },
            },
        );

        if (candidate < bestCut) {
            bestCut = candidate;
            bestCycle = [...pathEdges, k];
            yield dualFrame(
                `New best cut: ${candidate} using dual cycle ${bestCycle.join(", ")}.`,
                6,
                {
                    excluded: k,
                    pathEdges,
                    extra: { bestCut, cycle: bestCycle.join(",") },
                },
            );
        }
    }

    const cutIndices = bestCycle.map((index) => dualEdges[index]?.primal ?? -1);
    const cutLabels = cutIndices.map((index) => {
        const edge = edgeList[index];
        return edge ? `${edge[0]}-${edge[1]}(${edge[2]})` : "?";
    });
    yield dualFrame(
        `Done: minimum cut weight ${bestCut}, cut edges ${cutLabels.join(", ")}.`,
        7,
        {
            pathEdges: bestCycle,
            extra: {
                bestCut,
                cutIndices,
                cutEdges: cutLabels.join(","),
                cycle: bestCycle.join(","),
            },
        },
    );
}

/** The Planar Minimum Cut module, registered with the engine. */
const module: AlgorithmModule = {
    id: "planar-min-cut-duality",
    name: "Planar Minimum Cut (Dual)",
    category: "flow",
    complexity: { time: "O(E² log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["O", "A", "B", "C", "D"],
        edges: [
            ["O", "A", 1],
            ["O", "B", 1],
            ["O", "C", 1],
            ["O", "D", 1],
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "D", 1],
            ["D", "A", 1],
        ],
        rotation: {
            O: ["A", "D", "C", "B"],
            A: ["D", "O", "B"],
            B: ["A", "O", "C"],
            C: ["B", "O", "D"],
            D: ["C", "O", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build a rotation system from the planar embedding",
        "trace each face by walking half-edges: next(u→v) = (v, previous neighbor of u around v)",
        "create one dual vertex per face and one dual edge per primal edge",
        "for each dual edge e = (x, y, w): remove e and search a shortest x–y path",
        "relax dual edges with Dijkstra, keeping the shortest distance to each face",
        "candidate ← w + dist(y); this is the weight of a cycle through e",
        "keep the smallest candidate and remember its cycle",
        "done: the smallest dual cycle equals the minimum cut of the primal graph",
    ],
    education: {
        intuition:
            "A planar drawing lets you trade a cut for a cycle: the edges crossing any cut form a closed curve in the dual graph, and conversely every dual cycle separates the plane into two parts. With positive weights, minimizing the cut is exactly minimizing the cycle weight, and the shortest cycle through a fixed edge is that edge plus a shortest path between its endpoints after removing it.",
        invariants: [
            "Every directed half-edge is assigned to exactly one face.",
            "Faces = E − V + 2 for a connected plane graph.",
            "Each primal edge contributes one dual edge joining the faces on its two sides.",
        ],
        correctness:
            "Walking half-edges always returns to the starting directed edge because the rotation system is finite and each half-edge has a unique successor. A simple cycle in the dual bounds a region whose boundary edges form a cut in the primal; the dual cycle's weight is that cut's weight. Running Dijkstra with one edge removed finds the shortest cycle using that edge, and taking the minimum over all edges finds the shortest cycle overall, hence the minimum cut.",
        complexityRationale:
            "Face extraction visits each half-edge once, O(E). The shortest-cycle loop runs one Dijkstra per dual edge; each search is O(E log F) with a heap (O(F²) with the scans here), for O(E² log V) overall. The embedding, dual, and distance maps use O(V + E) space.",
        uses: [
            "Minimum cut on road or mesh networks embedded in the plane",
            "Image segmentation on a planar pixel graph",
            "Partitioning planar circuit layouts",
        ],
        references: [
            "Itai and Shiloach, Maximum flow in planar networks (1979)",
            "Reif, Minimum s-t cut in a planar graph is O(n log² n) (1983)",
            "Erickson, Algorithms, Chapter on planar graphs and duality",
        ],
        workedExample:
            "A wheel with a hub O and rim A-B-C-D, all weights 1. Isolating a rim vertex cuts its three incident edges for weight 3. In the dual, the four triangular faces ring the outer face, and the triangle formed by the two rim edges plus the spoke is a 3-cycle. The hub cut of weight 4 is the larger 4-cycle, so the minimum cut is 3.",
    },
};

export default module;
