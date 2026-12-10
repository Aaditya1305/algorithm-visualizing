/**
 * doubly-connected-edge-list.ts - DCEL construction and face traversal
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A doubly-connected edge list (DCEL) stores a planar straight-line graph as
 * a set of directed half-edges. Each half-edge knows its twin (the same edge
 * walked the other way), the next half-edge around the face on its left, and
 * its previous half-edge. Sorting the outgoing half-edges by angle at every
 * vertex makes `next` a permutation whose cycles are exactly the faces of the
 * embedding. The signed area of each cycle distinguishes bounded faces from
 * the single unbounded outer face.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) for the angular sorts plus O(E) for the traversal
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current half-edge is CYAN (active).
 *   - Its twin is PINK (highlight).
 *   - Half-edges already on the current face are GREEN (path).
 *   - Vertices of the current face are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every half-edge belongs to exactly one face cycle.
 *   - next is a permutation of the half-edges.
 *   - For a connected planar graph, V - E + F = 2.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

interface Task {
    points?: Pt[];
    edges?: Array<[number, number]>;
}

interface HalfEdge {
    from: number;
    to: number;
    twin: number;
    next: number;
    prev: number;
    visited: boolean;
    face: number;
}

/**
 * The DCEL generator.
 *
 * @param input `{ points, edges }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const points: Pt[] = (
        task.points ?? [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const edgeList: Array<[number, number]> =
        task.edges ?? [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
            [0, 2],
        ];

    const halfEdges: HalfEdge[] = [];
    const index = new Map<string, number>();
    for (const [u, v] of edgeList) {
        const a: HalfEdge = { from: u, to: v, twin: -1, next: -1, prev: -1, visited: false, face: -1 };
        const b: HalfEdge = { from: v, to: u, twin: -1, next: -1, prev: -1, visited: false, face: -1 };
        a.twin = halfEdges.length + 1;
        b.twin = halfEdges.length;
        index.set(`${u}-${v}`, halfEdges.length);
        index.set(`${v}-${u}`, halfEdges.length + 1);
        halfEdges.push(a, b);
    }

    const angle = (from: number, to: number): number => {
        const a = points[from] ?? ([0, 0] as Pt);
        const b = points[to] ?? ([0, 0] as Pt);
        return Math.atan2(b[1] - a[1], b[0] - a[0]);
    };
    const outgoing = new Map<number, number[]>();
    for (let h = 0; h < halfEdges.length; h += 1) {
        const edge = halfEdges[h] as HalfEdge;
        const list = outgoing.get(edge.from) ?? [];
        list.push(h);
        outgoing.set(edge.from, list);
    }
    for (const list of outgoing.values()) {
        list.sort((a, b) => {
            const ea = halfEdges[a] as HalfEdge;
            const eb = halfEdges[b] as HalfEdge;
            return angle(ea.from, ea.to) - angle(eb.from, eb.to);
        });
    }

    let step = 0;
    const frame = (
        line: number,
        description: string,
        edgeStates: Array<[number, EntityState]> = [],
        nodeStates: Array<[number, EntityState]> = [],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = points.map((point, i) => ({
            id: `p-${i}`,
            type: "node" as const,
            label: String(i),
            value: [point[0], point[1]],
            state: nodeStates.find(([v]) => v === i)?.[1] ?? "idle",
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { index: i, x: point[0], y: point[1] },
        }));
        const edges: VisualEdge[] = [...new Map(edgeStates).entries()].map(([h, state]) => {
            const edge = halfEdges[h] as HalfEdge;
            return {
                id: `h-${edge.from}-${edge.to}`,
                sourceId: `p-${edge.from}`,
                targetId: `p-${edge.to}`,
                label: `${edge.from}->${edge.to}`,
                state,
                directed: true,
            };
        });
        const faceCount = new Set(halfEdges.filter((edge) => edge.face >= 0).map((edge) => edge.face)).size;
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                vertices: points.length,
                edges: edgeList.length,
                halfEdges: halfEdges.length,
                faces: faceCount,
                ...extra,
            },
        };
    };

    yield frame(0, `Build a DCEL for ${points.length} vertices and ${edgeList.length} undirected edges.`);

    if (halfEdges.length === 0) {
        yield frame(8, "No edges were supplied, so the DCEL has only isolated vertices and no faces.");
        return;
    }

    for (let k = 0; k < edgeList.length; k += 1) {
        const [u, v] = edgeList[k] as [number, number];
        const h = index.get(`${u}-${v}`) ?? 0;
        const twin = (halfEdges[h] as HalfEdge).twin;
        yield frame(
            0,
            `Edge ${k}: create half-edge ${u}->${v} and its twin ${v}->${u}.`,
            [
                [h, "active"],
                [twin, "highlight"],
            ],
            [
                [u, "comparing"],
                [v, "comparing"],
            ],
            { edgeIndex: k },
        );
    }

    for (const [vertex, list] of [...outgoing.entries()].sort((a, b) => a[0] - b[0])) {
        yield frame(
            1,
            `At vertex ${vertex}, sort ${list.length} outgoing half-edge(s) counterclockwise.`,
            list.map((h) => [h, "comparing"] as [number, EntityState]),
            [[vertex, "active"]],
            { vertex, outgoing: list },
        );
    }

    for (let h = 0; h < halfEdges.length; h += 1) {
        const edge = halfEdges[h] as HalfEdge;
        const around = outgoing.get(edge.to) ?? [];
        const position = around.indexOf(edge.twin);
        const next = around[(position - 1 + around.length) % around.length] ?? edge.twin;
        edge.next = next;
        (halfEdges[next] as HalfEdge).prev = h;
        yield frame(
            2,
            `h = ${edge.from}->${edge.to}: the edge clockwise from its twin is ${(halfEdges[next] as HalfEdge).from}->${(halfEdges[next] as HalfEdge).to}, so next(h) is set.`,
            [
                [h, "active"],
                [edge.twin, "highlight"],
                [next, "comparing"],
            ],
            [
                [edge.from, "active"],
                [edge.to, "active"],
            ],
            { halfEdge: h, next, twin: edge.twin },
        );
    }

    yield frame(
        3,
        "Every next pointer is set, so prev(h) is the half-edge whose next is h.",
        [
            [0, "active"],
            [(halfEdges[0] as HalfEdge).next, "comparing"],
            [(halfEdges[0] as HalfEdge).prev, "highlight"],
        ],
        [],
        { prevOf: (halfEdges[0] as HalfEdge).prev },
    );

    let faceCount = 0;
    for (let start = 0; start < halfEdges.length; start += 1) {
        if ((halfEdges[start] as HalfEdge).visited) continue;
        const cycle: number[] = [];
        let current = start;
        yield frame(4, `Half-edge ${(halfEdges[start] as HalfEdge).from}->${(halfEdges[start] as HalfEdge).to} is unvisited: start a new face.`, [
            [start, "active"],
        ], []);
        do {
            const edge = halfEdges[current] as HalfEdge;
            edge.visited = true;
            edge.face = faceCount;
            cycle.push(current);
            const next = edge.next;
            yield frame(
                5,
                `Walk next: ${edge.from}->${edge.to} then ${(halfEdges[next] as HalfEdge).from}->${(halfEdges[next] as HalfEdge).to}.`,
                [
                    ...cycle.map((h) => [h, "path"] as [number, EntityState]),
                    [next, "active"] as [number, EntityState],
                ],
                cycle.map((h) => [(halfEdges[h] as HalfEdge).from, "visited"] as [number, EntityState]),
                { face: faceCount, cycleLength: cycle.length },
            );
            current = next;
        } while (current !== start);

        let area = 0;
        for (const h of cycle) {
            const edge = halfEdges[h] as HalfEdge;
            const a = points[edge.from] ?? ([0, 0] as Pt);
            const b = points[edge.to] ?? ([0, 0] as Pt);
            area += a[0] * b[1] - b[0] * a[1];
        }
        area /= 2;
        yield frame(
            6,
            `Face ${faceCount} closed after ${cycle.length} half-edge(s).`,
            cycle.map((h) => [h, "sorted"] as [number, EntityState]),
            cycle.map((h) => [(halfEdges[h] as HalfEdge).from, "sorted"] as [number, EntityState]),
            { face: faceCount, signedArea: area },
        );
        yield frame(
            7,
            `Signed area of face ${faceCount} is ${area.toFixed(3)}: ${area >= 0 ? "bounded (counterclockwise)" : "the outer face (clockwise)"}.`,
            cycle.map((h) => [h, "sorted"] as [number, EntityState]),
            [],
            { face: faceCount, signedArea: area },
        );
        faceCount += 1;
    }

    yield frame(
        8,
        `All ${faceCount} faces found. V - E + F = ${points.length} - ${edgeList.length} + ${faceCount} = ${points.length - edgeList.length + faceCount}.`,
        [],
        [],
        { euler: points.length - edgeList.length + faceCount, faceCount },
    );
}

/** The DCEL module, registered with the engine. */
const module: AlgorithmModule = {
    id: "doubly-connected-edge-list",
    name: "Doubly-Connected Edge List",
    category: "geometry",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
        ],
        edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 0],
            [0, 2],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "for each undirected edge create two twin half-edges",
        "at every vertex sort the outgoing half-edges by angle",
        "for a half-edge h arriving at v, let next(h) be the edge clockwise from twin(h)",
        "set prev(h) to the half-edge whose next is h",
        "for each half-edge not yet visited",
        "follow next pointers until returning to the start",
        "the visited cycle is one face",
        "compute its signed area: positive inside, negative for the outer face",
        "all faces found: V - E + F = 2 for a connected planar graph",
    ],
    education: {
        intuition:
            "Think of every undirected edge as two one-way streets. Standing on a street heading into a junction, the face on your left is bounded by the street you would take if you kept that face on your left, which is the outgoing street just clockwise from the one you came in on. Following that rule from street to street walks around one face and eventually returns to where you started. Doing it for every unvisited street enumerates all faces, including the single unbounded one.",
        invariants: [
            "Each undirected edge has exactly two half-edges that are twins of each other.",
            "next is a permutation: every half-edge has exactly one successor and one predecessor.",
            "The cycles of next partition all half-edges into face boundaries.",
        ],
        correctness:
            "At a vertex the outgoing half-edges are totally ordered by angle, so taking the one immediately clockwise from the incoming twin is well defined. This choice keeps the face on the left, and because the half-edge set is finite, repeatedly applying next must eventually revisit a half-edge. Since next is a permutation, the first repeated half-edge is the starting one, so each walk is a simple cycle. Different starting half-edges that are not yet visited produce disjoint cycles, hence every face is found exactly once. The shoelace sum over a cycle gives its signed area, positive for counterclockwise bounded faces and negative for the clockwise outer face.",
        complexityRationale:
            "Sorting the outgoing edges around each vertex costs O(deg(v) log deg(v)) and sums to O(E log E). Linking next and prev is O(1) per half-edge, and the face walks visit each half-edge once, so the traversal is O(E). Storing two half-edges per edge plus per-vertex lists uses O(V + E) space.",
        uses: [
            "Planar subdivisions in GIS and map rendering",
            "Polygon boolean operations and overlay",
            "Mesh data structures for finite element and graphics pipelines",
            "Voronoi and Delaunay post-processing",
        ],
        references: [
            "de Berg, M. et al., Computational Geometry: Algorithms and Applications, Springer, 2008, Chapter 2",
            "Muller, D. E. and Preparata, F. P., 'Finding the intersection of two convex polyhedra', Theoretical Computer Science 7, 1978",
            "Guibas, L. and Stolfi, J., 'Primitives for the manipulation of general subdivisions and the computation of Voronoi diagrams', ACM Transactions on Graphics 4, 1985",
        ],
        workedExample:
            "For a square 0-1-2-3 with the diagonal 0-2, there are 4 vertices, 5 undirected edges, and 10 half-edges. At vertex 0 the outgoing half-edges are 0->1 at angle 0, 0->2 at 45 degrees, and 0->3 at 90 degrees. Starting from 0->1, next follows the triangle 0->1, 1->2, 2->0 with signed area +8. The second face 0->2, 2->3, 3->0 has area +8, and the outer face 0->3, 3->2, 2->1, 1->0 has area -16. The areas sum to zero and V - E + F = 4 - 5 + 3 = 2.",
    },
};

export default module;
