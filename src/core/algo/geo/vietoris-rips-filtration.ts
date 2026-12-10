/**
 * vietoris-rips-filtration.ts - Vietoris-Rips filtration of a point set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Vietoris-Rips complex at radius r contains a simplex for every subset
 * of points whose pairwise distances are all at most r. Sweeping r upward
 * therefore produces a nested family of complexes, a filtration, whose
 * evolving topology is the input to persistent homology. In dimension two a
 * simplex is a vertex, an edge, or a triangle, so the complex is determined
 * by its edges and the triangles that close up.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3 + n^2 log n) for n points
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Isolated points are GRAY (unvisited).
 *   - Points touched by an edge are BLUE (visited).
 *   - Edges added at the current radius are CYAN (path).
 *   - Older edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The complex at radius r is a subset of the complex at any larger radius.
 *   - An edge appears exactly when its length is at most r.
 *   - A triangle appears exactly when all three of its edges are present.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

interface Task {
    points?: Pt[];
}

interface Pair {
    i: number;
    j: number;
    distance: number;
}

/**
 * The Vietoris-Rips filtration generator.
 *
 * @param input `{ points }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const points: Pt[] = (
        task.points ?? [
            [0, 0],
            [2, 0],
            [1, 1.5],
            [3, 1],
            [0.5, 3],
            [2.5, 3],
            [4, 2],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);

    const pairs: Pair[] = [];
    for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
            const a = points[i] as Pt;
            const b = points[j] as Pt;
            pairs.push({ i, j, distance: Math.hypot(a[0] - b[0], a[1] - b[1]) });
        }
    }
    const radii = [...new Set(pairs.map((pair) => pair.distance))].sort((a, b) => a - b);

    const triangleCount = (radius: number): number => {
        let count = 0;
        for (let i = 0; i < points.length; i += 1) {
            for (let j = i + 1; j < points.length; j += 1) {
                for (let k = j + 1; k < points.length; k += 1) {
                    const dik = distanceOf(i, k);
                    if (distanceOf(i, j) <= radius && distanceOf(j, k) <= radius && dik <= radius) {
                        count += 1;
                    }
                }
            }
        }
        return count;
    };

    const distanceOf = (i: number, j: number): number => {
        const a = points[i] as Pt;
        const b = points[j] as Pt;
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };

    let step = 0;
    let radius = 0;
    let addedThisRadius = new Set<string>();

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const activeEdges = pairs.filter((pair) => pair.distance <= radius);
        const touched = new Set<number>();
        for (const pair of activeEdges) {
            touched.add(pair.i);
            touched.add(pair.j);
        }
        const entities: VisualEntity[] = points.map((point, index) => ({
            id: `p-${index}`,
            type: "node" as const,
            label: String(index),
            value: [point[0], point[1]],
            state: touched.has(index) ? "visited" : "unvisited",
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { index, x: point[0], y: point[1] },
        }));
        const edges: VisualEdge[] = activeEdges.map((pair) => ({
            id: `e-${pair.i}-${pair.j}`,
            sourceId: `p-${pair.i}`,
            targetId: `p-${pair.j}`,
            label: pair.distance.toFixed(2),
            state: addedThisRadius.has(`e-${pair.i}-${pair.j}`) ? "path" : "sorted",
            directed: false,
        }));
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                radius,
                vertices: points.length,
                edges: activeEdges.length,
                triangles: triangleCount(radius),
                ...extra,
            },
        };
    };

    yield frame(0, `Compute the Vietoris-Rips filtration of ${points.length} points.`);
    yield frame(1, `Filtration radii: ${radii.map((value) => value.toFixed(2)).join(", ")}.`, {
        radii,
    });
    yield frame(2, "Start with the empty complex at radius 0.");

    for (const next of radii) {
        radius = next;
        addedThisRadius = new Set(
            pairs
                .filter((pair) => pair.distance === next)
                .map((pair) => `e-${pair.i}-${pair.j}`),
        );
        yield frame(3, `Radius r = ${next.toFixed(3)}.`, { threshold: next });
        yield frame(4, `Add ${addedThisRadius.size} edge(s) of length ${next.toFixed(3)}.`, {
            threshold: next,
        });
        const triangles = triangleCount(radius);
        const previousTriangles = triangleCount(radius - 1e-12);
        yield frame(5, `Triangles present: ${triangles} (${triangles - previousTriangles} new).`, {
            threshold: next,
        });
        yield frame(6, `At r = ${next.toFixed(3)}: ${addedEdgesSoFar(radius)} edges and ${triangles} triangles.`, {
            threshold: next,
        });
    }

    function addedEdgesSoFar(at: number): number {
        return pairs.filter((pair) => pair.distance <= at).length;
    }

    const last = radii[radii.length - 1] ?? 0;
    yield frame(
        7,
        `At the largest radius ${last.toFixed(3)} the complex is the full simplex on ${points.length} points.`,
        { complete: true },
    );
}

/** The Vietoris-Rips module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vietoris-rips-filtration",
    name: "Vietoris-Rips Filtration",
    category: "geometry",
    complexity: { time: "O(n^3 + n^2 log n)", space: "O(n^2)" },
    defaultInput: {
        points: [
            [0, 0],
            [2, 0],
            [1, 1.5],
            [3, 1],
            [0.5, 3],
            [2.5, 3],
            [4, 2],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute every pairwise distance d(i, j) between the points",
        "collect the distinct distances into a sorted filtration",
        "start with the empty complex at radius 0",
        "for each radius r in increasing order",
        "add the edge (i, j) whenever d(i, j) <= r",
        "add the triangle (i, j, k) when all three edges are present",
        "record the counts of vertices, edges, and triangles",
        "the last radius gives the complete simplex on all points",
    ],
    education: {
        intuition:
            "Grow a disk around every point and watch the disks overlap. Two points become connected at the radius equal to their distance, three points form a filled triangle once all three pairs are connected, and so on. Recording which simplices appear at which radius captures the shape's topology at every scale instead of committing to one scale.",
        invariants: [
            "Complexes are nested: every simplex present at radius r is present at every larger radius.",
            "An edge exists exactly when its length is at most the current radius.",
            "A triangle exists exactly when its three edges exist.",
        ],
        correctness:
            "By definition the Vietoris-Rips complex contains a simplex if and only if all of its pairwise distances are at most r. The algorithm adds edges exactly at their length and counts triangles by testing the three edges, so each snapshot matches the definition. Because the edge set only grows with r, the snapshots form a valid filtration. At the largest pairwise distance every pair is an edge, so every triple is a triangle and the complex is the full simplex.",
        complexityRationale:
            "There are O(n^2) pairs. Sorting the distinct distances costs O(n^2 log n), and testing every triple for each radius costs O(n^3) in total (or O(n^3) per naive radius, reduced by updating counts incrementally). The edge and distance tables use O(n^2) space.",
        uses: [
            "Topological data analysis of point clouds",
            "Detecting holes and clusters in sensor data",
            "Shape descriptors for molecules and images",
            "Input to persistent homology software such as Ripser and Gudhi",
        ],
        references: [
            "Edelsbrunner, H. and Harer, J., Computational Topology: An Introduction, American Mathematical Society, 2010",
            "Vietoris, L., 'Uber den hoheren Zusammenhang kompakter Raume', Mathematische Annalen, 1927",
            "Rips, E., as described in Gromov, M., 'Hyperbolic groups', Essays in Group Theory, 1987",
        ],
        workedExample:
            "For three points at the corners of a triangle with sides 3, 4, and 5: at r below 3 there are no edges, at r = 3 the first edge appears, at r = 4 the second appears, and at r = 5 the third closes the triangle. The complex is a single edge for r in [3, 4), a path for r in [4, 5), and a filled triangle at r = 5.",
    },
};

export default module;
