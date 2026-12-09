/**
 * catmull-clark-subdivision.ts - Catmull-Clark Subdivision
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Catmull-Clark turns any polygon mesh into a smoother quad mesh. For one
 * round it creates three kinds of new points and reconnects them:
 *
 *   face point   F = average of a face's vertices
 *   edge point   E = average of the edge ends and its two adjacent face points
 *   vertex point V = (F_avg + 2·R_avg + (n-3)·P) / n
 *
 * Here n is the valence of the vertex, P its position, F_avg the average of
 * adjacent face points, and R_avg the average of adjacent edge midpoints.
 * Each original face is replaced by one quad per corner, so every face becomes
 * four quads and the surface converges to a bicubic B-spline patch.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E + F) per iteration
 *   Space: O(V + E + F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Original vertices are nodes; mesh edges connect them.
 *   - Face points are PINK (highlight).
 *   - Edge points are YELLOW (comparing).
 *   - Vertex points are BLUE (active).
 *   - The refined mesh is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every face after one round is a quad.
 *   - The Euler characteristic V - E + F is preserved.
 *   - Counts satisfy V' = V + E + F, E' = 2E + 4F, F' = 4F for a quad mesh.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Mesh {
    points: Pt[];
    faces: number[][];
}

interface EdgeInfo {
    a: number;
    b: number;
    faces: number[];
}

/**
 * Average a list of points.
 *
 * @param points Points to average.
 * @returns The centroid, or the origin when empty.
 */
function average(points: Pt[]): Pt {
    let x = 0;
    let y = 0;
    for (const point of points) {
        x += point[0];
        y += point[1];
    }
    const count = Math.max(1, points.length);
    return [x / count, y / count];
}

/**
 * Build one node entity.
 *
 * @param id Stable entity id.
 * @param p Position in mesh coordinates.
 * @param state Visual state.
 * @param label Short label.
 * @param kind Metadata tag such as "vertex" or "face".
 * @returns Node entity.
 */
function makeNode(
    id: string,
    p: Pt,
    state: EntityState,
    label: string,
    kind: string,
): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [p[0], p[1]],
        state,
        x: p[0] * 45,
        y: -p[1] * 45,
        width: 0,
        height: 0,
        metadata: { kind, x: p[0], y: p[1] },
    };
}

/**
 * Draw a mesh plus optional extra nodes.
 *
 * @param points Mesh vertices.
 * @param faces Faces as vertex index lists.
 * @param states Optional "v-index" to state overrides.
 * @param extras Additional nodes to draw beside the mesh.
 * @returns Entities and deduplicated mesh edges.
 */
function drawMesh(
    points: Pt[],
    faces: number[][],
    states: Map<string, EntityState> = new Map(),
    extras: Array<{ id: string; p: Pt; state: EntityState; label: string; kind: string }> = [],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = points.map((p, index) =>
        makeNode(`v-${index}`, p, states.get(`v-${index}`) ?? "idle", `v${index}`, "vertex"),
    );
    for (const extra of extras) {
        entities.push(makeNode(extra.id, extra.p, extra.state, extra.label, extra.kind));
    }

    const seen = new Set<string>();
    const edges: VisualEdge[] = [];
    faces.forEach((face) => {
        for (let k = 0; k < face.length; k += 1) {
            const a = face[k] ?? 0;
            const b = face[(k + 1) % face.length] ?? 0;
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({
                id: `e-${key}`,
                sourceId: `v-${a}`,
                targetId: `v-${b}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    });
    return { entities, edges };
}

/**
 * The Catmull-Clark generator.
 *
 * @param input `{ points, faces, iterations }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; faces?: number[][]; iterations?: number } | null) ?? {};
    let mesh: Mesh = {
        points: task.points ?? [
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 1],
            [1, 1],
            [2, 1],
            [0, 2],
            [1, 2],
            [2, 2],
        ],
        faces: task.faces ?? [
            [0, 1, 4, 3],
            [1, 2, 5, 4],
            [3, 4, 7, 6],
            [4, 5, 8, 7],
        ],
    };
    const iterations = Math.max(1, Math.min(2, Math.floor(task.iterations ?? 1)));
    let step = 0;

    const frame = (
        drawing: { entities: VisualEntity[]; edges: VisualEdge[] },
        codeLineNumber: number,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: drawing.entities,
        edges: drawing.edges,
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield frame(
        drawMesh(mesh.points, mesh.faces),
        0,
        `Input quad mesh: ${mesh.points.length} vertices, ${mesh.faces.length} faces.`,
        { vertices: mesh.points.length, faces: mesh.faces.length },
    );

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const facePoints: Pt[] = mesh.faces.map((face) =>
            average(face.map((index) => mesh.points[index] ?? [0, 0])),
        );
        yield frame(
            drawMesh(
                mesh.points,
                mesh.faces,
                new Map(),
                facePoints.map((p, index) => ({
                    id: `f-${index}`,
                    p,
                    state: "highlight" as EntityState,
                    label: `f${index}`,
                    kind: "face",
                })),
            ),
            1,
            `Face points computed for ${facePoints.length} faces.`,
            { facePoints: facePoints.length },
        );

        const edgeMap = new Map<string, EdgeInfo>();
        mesh.faces.forEach((face, faceIndex) => {
            for (let k = 0; k < face.length; k += 1) {
                const a = face[k] ?? 0;
                const b = face[(k + 1) % face.length] ?? 0;
                const key = a < b ? `${a}-${b}` : `${b}-${a}`;
                let info = edgeMap.get(key);
                if (!info) {
                    info = { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
                    edgeMap.set(key, info);
                }
                info.faces.push(faceIndex);
            }
        });
        const edgeKeys = [...edgeMap.keys()];

        const edgePoints = new Map<string, Pt>();
        for (const key of edgeKeys) {
            const info = edgeMap.get(key);
            if (!info) continue;
            const a = mesh.points[info.a] ?? [0, 0];
            const b = mesh.points[info.b] ?? [0, 0];
            if (info.faces.length === 2) {
                const f1 = facePoints[info.faces[0] ?? 0] ?? [0, 0];
                const f2 = facePoints[info.faces[1] ?? 0] ?? [0, 0];
                edgePoints.set(key, [
                    (a[0] + b[0] + f1[0] + f2[0]) / 4,
                    (a[1] + b[1] + f1[1] + f2[1]) / 4,
                ]);
            } else {
                edgePoints.set(key, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
            }
        }

        yield frame(
            drawMesh(mesh.points, mesh.faces, new Map(), [
                ...facePoints.map((p, index) => ({
                    id: `f-${index}`,
                    p,
                    state: "highlight" as EntityState,
                    label: `f${index}`,
                    kind: "face",
                })),
                ...edgeKeys.map((key) => ({
                    id: `e-${key}`,
                    p: edgePoints.get(key) ?? [0, 0],
                    state: "comparing" as EntityState,
                    label: "",
                    kind: "edge",
                })),
            ]),
            2,
            `Edge points computed for ${edgeKeys.length} edges.`,
            { edgePoints: edgeKeys.length },
        );

        const incidentFaces: number[][] = mesh.points.map(() => []);
        const incidentEdges: string[][] = mesh.points.map(() => []);
        const boundaryNeighbors: number[][] = mesh.points.map(() => []);
        mesh.faces.forEach((face, faceIndex) => {
            for (const vertex of face) incidentFaces[vertex]?.push(faceIndex);
        });
        for (const [key, info] of edgeMap) {
            incidentEdges[info.a]?.push(key);
            incidentEdges[info.b]?.push(key);
            if (info.faces.length < 2) {
                boundaryNeighbors[info.a]?.push(info.b);
                boundaryNeighbors[info.b]?.push(info.a);
            }
        }

        const vertexPoints: Pt[] = mesh.points.map((p, vertex) => {
            const neighbors = boundaryNeighbors[vertex] ?? [];
            if (neighbors.length >= 2) {
                const n1 = mesh.points[neighbors[0] ?? 0] ?? p;
                const n2 = mesh.points[neighbors[1] ?? 0] ?? p;
                return [(n1[0] + 6 * p[0] + n2[0]) / 8, (n1[1] + 6 * p[1] + n2[1]) / 8];
            }
            if (neighbors.length === 1) {
                const n1 = mesh.points[neighbors[0] ?? 0] ?? p;
                return [0.75 * p[0] + 0.25 * n1[0], 0.75 * p[1] + 0.25 * n1[1]];
            }
            const adjacentFaces = incidentFaces[vertex] ?? [];
            const adjacentEdges = incidentEdges[vertex] ?? [];
            const valence = adjacentEdges.length;
            if (valence === 0) return p;
            const faceAverage = average(adjacentFaces.map((index) => facePoints[index] ?? [0, 0]));
            const edgeMidAverage = average(
                adjacentEdges.map((key) => {
                    const info = edgeMap.get(key);
                    if (!info) return [0, 0] as Pt;
                    const a = mesh.points[info.a] ?? [0, 0];
                    const b = mesh.points[info.b] ?? [0, 0];
                    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Pt;
                }),
            );
            return [
                (faceAverage[0] + 2 * edgeMidAverage[0] + (valence - 3) * p[0]) / valence,
                (faceAverage[1] + 2 * edgeMidAverage[1] + (valence - 3) * p[1]) / valence,
            ];
        });

        yield frame(
            drawMesh(mesh.points, mesh.faces, new Map(), [
                ...facePoints.map((p, index) => ({
                    id: `f-${index}`,
                    p,
                    state: "highlight" as EntityState,
                    label: `f${index}`,
                    kind: "face",
                })),
                ...edgeKeys.map((key) => ({
                    id: `e-${key}`,
                    p: edgePoints.get(key) ?? [0, 0],
                    state: "comparing" as EntityState,
                    label: "",
                    kind: "edge",
                })),
                ...vertexPoints.map((p, index) => ({
                    id: `vp-${index}`,
                    p,
                    state: "active" as EntityState,
                    label: "",
                    kind: "vertex-point",
                })),
            ]),
            3,
            `Vertex points computed for ${vertexPoints.length} vertices.`,
            { vertexPoints: vertexPoints.length },
        );

        const vertexCount = mesh.points.length;
        const edgeIndex = new Map<string, number>();
        edgeKeys.forEach((key, index) => edgeIndex.set(key, index));
        const newPoints: Pt[] = [...vertexPoints];
        for (const key of edgeKeys) newPoints.push(edgePoints.get(key) ?? [0, 0]);
        facePoints.forEach((p) => newPoints.push(p));

        const newFaces: number[][] = [];
        mesh.faces.forEach((face, faceIndex) => {
            for (let k = 0; k < face.length; k += 1) {
                const current = face[k] ?? 0;
                const next = face[(k + 1) % face.length] ?? 0;
                const previous = face[(k - 1 + face.length) % face.length] ?? 0;
                const nextKey = current < next ? `${current}-${next}` : `${next}-${current}`;
                const previousKey =
                    current < previous ? `${current}-${previous}` : `${previous}-${current}`;
                newFaces.push([
                    current,
                    vertexCount + (edgeIndex.get(nextKey) ?? 0),
                    vertexCount + edgeKeys.length + faceIndex,
                    vertexCount + (edgeIndex.get(previousKey) ?? 0),
                ]);
            }
        });

        const newMesh: Mesh = { points: newPoints, faces: newFaces };
        yield frame(
            drawMesh(newMesh.points, newMesh.faces, new Map(), []),
            4,
            `Reconnected the mesh into ${newFaces.length} quads.`,
            { quads: newFaces.length },
        );

        mesh = newMesh;
        yield frame(
            drawMesh(mesh.points, mesh.faces),
            5,
            `Mesh replaced: ${mesh.points.length} vertices and ${mesh.faces.length} faces.`,
            { vertices: mesh.points.length, faces: mesh.faces.length },
        );

        yield frame(
            drawMesh(mesh.points, mesh.faces, new Map(), []),
            6,
            `Iteration ${iteration + 1} of ${iterations} complete.`,
            { iteration: iteration + 1 },
        );
    }

    const edgeSet = new Set<string>();
    mesh.faces.forEach((face) => {
        for (let k = 0; k < face.length; k += 1) {
            const a = face[k] ?? 0;
            const b = face[(k + 1) % face.length] ?? 0;
            edgeSet.add(a < b ? `${a}-${b}` : `${b}-${a}`);
        }
    });
    const edgeTotal = edgeSet.size;
    const euler = mesh.points.length - edgeTotal + mesh.faces.length;
    yield frame(
        drawMesh(
            mesh.points,
            mesh.faces,
            new Map(mesh.points.map((_, index) => [`v-${index}`, "sorted" as EntityState])),
            [],
        ),
        7,
        `Done: ${mesh.points.length} vertices, ${edgeTotal} edges, ${mesh.faces.length} faces, Euler ${euler}.`,
        {
            vertices: mesh.points.length,
            edges: edgeTotal,
            faces: mesh.faces.length,
            euler,
        },
    );
}

/** The Catmull-Clark module, registered with the engine. */
const module: AlgorithmModule = {
    id: "catmull-clark-subdivision",
    name: "Catmull-Clark Subdivision",
    category: "geometry",
    complexity: { time: "O(V + E + F)", space: "O(V + E + F)" },
    defaultInput: {
        points: [
            [0, 0],
            [1, 0],
            [2, 0],
            [0, 1],
            [1, 1],
            [2, 1],
            [0, 2],
            [1, 2],
            [2, 2],
        ],
        faces: [
            [0, 1, 4, 3],
            [1, 2, 5, 4],
            [3, 4, 7, 6],
            [4, 5, 8, 7],
        ],
        iterations: 1,
    },
    visualType: "point",
    run,
    pseudocode: [
        "copy the input vertices, edges, and faces",
        "for each face f: facePoint[f] <- average of its vertices",
        "for each edge e: edgePoint[e] <- average of endpoints and adjacent face points",
        "for each vertex v: vertexPoint[v] <- (F + 2R + (n-3)P) / n",
        "connect each corner to its edge and face points to form four quads per face",
        "replace the mesh with the subdivided mesh",
        "repeat for the requested number of iterations",
        "done: the mesh is smoother after each round",
    ],
    education: {
        intuition:
            "Catmull-Clark places a new point in the middle of every face, in the middle of every edge, and moves every original vertex toward its neighborhood. Connecting them turns each n-gon into n quads. Repeating the process converges to a smooth limit surface that generalizes cubic B-splines to arbitrary meshes.",
        invariants: [
            "After one round every face is a quad.",
            "The number of vertices becomes V + E + F.",
            "The Euler characteristic V - E + F is unchanged.",
        ],
        correctness:
            "The face and edge rules are affine averages, so they lie in the convex hull of their inputs. The vertex rule is the standard bicubic B-spline mask expressed in terms of face, edge, and vertex neighborhoods. Because the new mesh preserves the topology and applies these masks uniformly, the sequence of meshes converges to a C² surface away from extraordinary vertices, matching the Catmull-Clark limit surface.",
        complexityRationale:
            "Each face, edge, and vertex is visited a constant number of times per iteration, so one round costs O(V + E + F). The new mesh stores V + E + F vertices and 4F faces, the same asymptotic size.",
        uses: [
            "Smoothing polygonal models in 3D graphics",
            "Generating smooth surfaces from control meshes",
            "Quad-dominant remeshing",
        ],
        references: [
            "Catmull and Clark, Recursively Generated B-Spline Surfaces on Arbitrary Topological Meshes, Computer-Aided Design 1978",
            "Subira-Ripoll and Pascual, Subdivision Surfaces, Springer 2008",
        ],
        workedExample:
            "A single quad with four vertices becomes four quads after one round: one face point, four edge points, and four vertex points give nine vertices. The counts are V' = 4 + 4 + 1 = 9, E' = 2·4 + 4·1 = 12, F' = 4, and the Euler characteristic stays 1.",
    },
};

export default module;
