/**
 * winged-edge.ts - Winged-Edge Mesh Representation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A winged-edge structure represents a polygon mesh with one record per
 * undirected edge. Each record names its two endpoints, the face on each side,
 * and four "wings": the previous and next edges around the left face and around
 * the right face. From one edge you can therefore walk a face boundary or move
 * to the adjacent face without a separate half-edge object.
 *
 * The visualization builds the table from a face list, assigning the left and
 * right sides as each face loop is seen, then follows next pointers to recover
 * a face loop and checks the Euler characteristic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Build:       O(E) expected with a hash of endpoint pairs
 *   Face walk:   O(k) for a face with k edges
 *   Space:       O(V + E + F)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices are nodes; winged edges are undirected links labeled by id.
 *   - The edge being created or wired is YELLOW (comparing).
 *   - Edges on the traversed face loop are PURPLE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every undirected edge appears exactly once.
 *   - Each side stores its own next and previous pointers.
 *   - For a closed orientable mesh, V - E + F = 2.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface WingedEdge {
    id: number;
    a: number;
    b: number;
    lf: number;
    rf: number;
    lp: number;
    ln: number;
    rp: number;
    rn: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: Array<[number, number]>; faces?: number[][] } | null) ?? {};
    const vertices: Array<[number, number]> = (
        Array.isArray(task.vertices) && task.vertices.length > 0
            ? task.vertices
            : [[0, 0], [1, 0], [1, 1], [0, 1]]
    )
        .slice(0, 10)
        .map((v): [number, number] => [v?.[0] ?? 0, v?.[1] ?? 0]);

    const rawFaces = Array.isArray(task.faces) ? task.faces : [[0, 1, 2], [0, 2, 3]];
    const faces: number[][] = [];
    for (const raw of rawFaces.slice(0, 8)) {
        const loop: number[] = [];
        for (const index of raw) {
            if (index < 0 || index >= vertices.length) continue;
            if (loop.length > 0 && loop[loop.length - 1] === index) continue;
            loop.push(index);
        }
        if (loop.length > 1 && loop[0] === loop[loop.length - 1]) loop.pop();
        if (loop.length >= 3) faces.push(loop);
    }

    const edges: WingedEdge[] = [];
    const lookup = new Map<string, number>();
    let step = 0;
    let activeEdge: number | null = null;
    let path = new Set<number>();

    const findOrCreate = (u: number, v: number): number => {
        const key = `${Math.min(u, v)},${Math.max(u, v)}`;
        const hit = lookup.get(key);
        if (hit !== undefined) return hit;
        const id = edges.length;
        edges.push({ id, a: u, b: v, lf: -1, rf: -1, lp: -1, ln: -1, rp: -1, rn: -1 });
        lookup.set(key, id);
        return id;
    };

    const traverse = (face: number): { loop: number[]; used: number[] } => {
        const loop = faces[face] ?? [];
        if (loop.length < 2) return { loop: [], used: [] };
        const used: number[] = [];
        const seen: number[] = [loop[0] ?? 0];
        let u = loop[0] ?? 0;
        let v = loop[1] ?? 0;
        for (let guard = 0; guard < 4 * edges.length + 4; guard += 1) {
            const id = lookup.get(`${Math.min(u, v)},${Math.max(u, v)}`);
            if (id === undefined) break;
            used.push(id);
            const edge = edges[id];
            if (!edge) break;
            seen.push(v);
            const forward = edge.a === u && edge.b === v;
            const next = forward ? edge.ln : edge.rn;
            if (next < 0) break;
            const nextEdge = edges[next];
            if (!nextEdge) break;
            const nu = v;
            const nv = nextEdge.a === v ? nextEdge.b : nextEdge.a;
            u = nu;
            v = nv;
            if (u === (loop[0] ?? 0) && v === (loop[1] ?? 0)) break;
        }
        if (seen.length > 1 && seen[seen.length - 1] === seen[0]) seen.pop();
        return { loop: seen, used };
    };

    const edgeState = (edge: WingedEdge): EntityState => {
        if (edge.id === activeEdge) return "comparing";
        if (path.has(edge.id)) return "path";
        return edge.lf >= 0 && edge.rf >= 0 ? "visited" : "idle";
    };

    const verticesInPath = (used: number[]): Set<number> => {
        const set = new Set<number>();
        for (const id of used) {
            const edge = edges[id];
            if (edge) {
                set.add(edge.a);
                set.add(edge.b);
            }
        }
        return set;
    };

    const entities = (pathVertices: Set<number> = new Set()): VisualEntity[] =>
        vertices.map((point, index) => ({
            id: `v-${index}`,
            type: "node",
            label: String(index),
            value: index,
            state: pathVertices.has(index) ? "path" : "sorted",
            x: point[0],
            y: point[1],
            width: 0,
            height: 0,
            metadata: { index },
        }));

    const edgeList = (): VisualEdge[] =>
        edges.map((edge) => ({
            id: `e-${edge.id}`,
            sourceId: `v-${edge.a}`,
            targetId: `v-${edge.b}`,
            label: String(edge.id),
            state: edgeState(edge),
            directed: false,
        }));

    const frame = (
        description: string,
        line: number,
        extra: VisualFrame["meta"] = {},
        pathVertices: Set<number> = new Set(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: entities(pathVertices),
        edges: edgeList(),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            vertices: vertices.length,
            edges: edges.length,
            faces: faces.length,
            euler: vertices.length - edges.length + faces.length,
            face: -1,
            faceLoop: [],
            table: edges.map((e) => ({
                id: e.id,
                a: e.a,
                b: e.b,
                lf: e.lf,
                rf: e.rf,
                lp: e.lp,
                ln: e.ln,
                rp: e.rp,
                rn: e.rn,
            })),
            ...extra,
        },
    });

    yield frame(`Initialize an empty winged-edge table over ${vertices.length} vertices.`, 0);
    step += 1;

    for (let f = 0; f < faces.length; f += 1) {
        const loop = faces[f] ?? [];
        yield frame(`Face ${f}: directed loop [${loop.join(" -> ")}].`, 1);
        step += 1;

        const ids: number[] = [];
        for (let t = 0; t < loop.length; t += 1) {
            const u = loop[t] ?? 0;
            const v = loop[(t + 1) % loop.length] ?? 0;
            const key = `${Math.min(u, v)},${Math.max(u, v)}`;
            const existed = lookup.has(key);
            const id = findOrCreate(u, v);
            ids.push(id);
            activeEdge = id;
            yield frame(
                `Directed edge ${u}->${v}: ${existed ? `edge ${id} already exists` : `create edge ${id}`}.`,
                2,
            );
            step += 1;
        }

        for (let t = 0; t < loop.length; t += 1) {
            const u = loop[t] ?? 0;
            const v = loop[(t + 1) % loop.length] ?? 0;
            const id = ids[t] ?? 0;
            const next = ids[(t + 1) % loop.length] ?? 0;
            const previous = ids[(t - 1 + loop.length) % loop.length] ?? 0;
            const edge = edges[id];
            if (!edge) continue;
            activeEdge = id;
            if (edge.a === u && edge.b === v) {
                edge.lf = f;
                edge.ln = next;
                edge.lp = previous;
                yield frame(
                    `Edge ${id} is seen as ${u}->${v}, so it is on the LEFT of face ${f}: ln = ${next}, lp = ${previous}.`,
                    3,
                );
            } else {
                edge.rf = f;
                edge.rn = next;
                edge.rp = previous;
                yield frame(
                    `Edge ${id} is seen as ${u}->${v}, the reverse use, so it is on the RIGHT of face ${f}: rn = ${next}, rp = ${previous}.`,
                    4,
                );
            }
            step += 1;
        }
    }

    activeEdge = null;
    yield frame(`Traverse face 0 by following next pointers from vertex ${faces[0]?.[0] ?? 0}.`, 5);
    step += 1;

    const walked = traverse(0);
    path = new Set(walked.used);
    const pathVertices = verticesInPath(walked.used);
    yield frame(
        `Face 0 loop recovered: [${walked.loop.join(" -> ")}].`,
        6,
        { face: 0, faceLoop: walked.loop },
        pathVertices,
    );
    step += 1;

    yield frame(
        `Done: V=${vertices.length}, E=${edges.length}, F=${faces.length}, V-E+F=${vertices.length - edges.length + faces.length}.`,
        7,
    );
}

/** The winged-edge module, registered with the engine. */
const module: AlgorithmModule = {
    id: "winged-edge",
    name: "Winged-Edge Mesh",
    category: "data-structures",
    complexity: { time: "O(E) build, O(k) face walk", space: "O(V + E + F)" },
    defaultInput: {
        vertices: [[0, 0], [1, 0], [1, 1], [0, 1]],
        faces: [[0, 1, 2], [0, 2, 3]],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize an empty winged-edge table",
        "for each face, take its directed edge loop",
        "find or create the undirected edge for (u, v)",
        "if the edge is seen as u->v, set its left face and left next/prev wings",
        "if the edge is seen as v->u, set its right face and right next/prev wings",
        "traverse a face by following the next pointers",
        "report the vertex loop of that face",
        "done: check that V - E + F gives the Euler characteristic",
    ],
    education: {
        intuition:
            "A mesh edge has two sides. Instead of storing separate half-edges, a winged-edge record keeps both sides in one object: two endpoint vertices, a face for each side, and for each side the edges that come immediately before and after it around that face. Those four wings are enough to circulate any face or cross to its neighbor.",
        invariants: [
            "Each undirected edge has exactly one record.",
            "For a directed use u->v on the left, ln starts at v and lp ends at u.",
            "For the reverse use v->u on the right, rn and rp describe the other face.",
        ],
        correctness:
            "When a face loop is inserted, each directed use u->v either creates an edge or finds the edge already created by the opposite use v->u, in which case this face must be the right side. Assigning next and previous from the same loop keeps each side's cycle consistent. Following next pointers therefore returns exactly the vertices of the face, and each edge is counted once, so V - E + F is the Euler characteristic of the surface.",
        complexityRationale:
            "Endpoint pairs are hashed, so each directed use costs expected O(1), and there are O(E) of them across all faces. Walking a face touches each of its k edges once, O(k). Storage is one record per edge plus the vertex and face lists.",
        uses: [
            "Polygon mesh processing and subdivision surfaces",
            "Geometry kernels that need adjacency around faces",
            "Finite-element mesh data structures",
        ],
        references: [
            "Baumgart, Winged-Edge Polyhedron Representation, Stanford AI Memo 1972",
            "Mantyla, An Introduction to Solid Modeling",
        ],
        workedExample:
            "A square split into triangles [0,1,2] and [0,2,3] has 4 vertices and 5 edges. The first face creates edges 0-1, 1-2, 2-0 on the left. The second face reuses edge 0-2 in the opposite direction, so that edge gets a right face, while 2-3 and 3-0 are new. V - E + F = 4 - 5 + 2 = 1, the Euler characteristic of a disk.",
    },
};

export default module;
