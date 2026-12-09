/**
 * hausdorff-distance.ts – Hausdorff Distance Between Point Sets
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The directed Hausdorff distance from A to B is the worst nearest-neighbor
 * distance:
 *
 *   h(A, B) = max over a in A of ( min over b in B of d(a, b) )
 *
 * It answers "if I stand anywhere in A, how far might I be from B?". The
 * symmetric Hausdorff distance is H(A, B) = max(h(A, B), h(B, A)). Unlike the
 * Fréchet distance it ignores order, so it is the natural mismatch measure for
 * unordered point clouds and shapes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(|A|·|B|) by direct scan
 *   Space: O(1) beyond the inputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The outer point being processed is YELLOW (comparing).
 *   - The inner point being tested is also YELLOW.
 *   - The current nearest neighbor is PINK (highlight).
 *   - Recorded nearest-neighbor links are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - H(A, B) = 0 exactly when the two sets coincide.
 *   - H is symmetric, H(A, B) = H(B, A).
 *   - H satisfies the triangle inequality on compact sets.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

interface Pair {
    from: "A" | "B";
    ai: number;
    bi: number;
    distance: number;
}

/**
 * Build nodes and nearest-neighbor edges for one frame.
 *
 * @param a First point set.
 * @param b Second point set.
 * @param active Outer point currently processed.
 * @param scanning Inner point currently compared.
 * @param nearest Nearest neighbor found so far for the outer point.
 * @param pairs Every nearest-neighbor link recorded so far.
 * @returns Nodes for both sets and the recorded links.
 */
function makeEntities(
    a: Pt[],
    b: Pt[],
    active: { set: "A" | "B"; index: number } | null,
    scanning: { set: "A" | "B"; index: number } | null,
    nearest: { set: "A" | "B"; index: number } | null,
    pairs: Pair[],
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const linked = new Set<string>();
    for (const pair of pairs) {
        linked.add(`A-${pair.ai}`);
        linked.add(`B-${pair.bi}`);
    }

    const nodeFor = (set: "A" | "B", index: number, point: Pt): VisualEntity => {
        let state: VisualEntity["state"] = "idle";
        if (active?.set === set && active.index === index) {
            state = "comparing";
        } else if (scanning?.set === set && scanning.index === index) {
            state = "comparing";
        } else if (nearest?.set === set && nearest.index === index) {
            state = "highlight";
        } else if (linked.has(`${set}-${index}`)) {
            state = "visited";
        }
        return {
            id: `${set.toLowerCase()}-${index}`,
            type: "node" as const,
            label: `${set}${index}`,
            value: [point[0], point[1]],
            state,
            x: point[0] * 40,
            y: -point[1] * 40,
            width: 0,
            height: 0,
            metadata: { set, index, x: point[0], y: point[1] },
        };
    };

    const entities: VisualEntity[] = [
        ...a.map((point, index) => nodeFor("A", index, point)),
        ...b.map((point, index) => nodeFor("B", index, point)),
    ];

    const edges: VisualEdge[] = pairs.map((pair) => ({
        id: `pair-${pair.from}-${pair.ai}-${pair.bi}`,
        sourceId: pair.from === "A" ? `a-${pair.ai}` : `b-${pair.bi}`,
        targetId: pair.from === "A" ? `b-${pair.bi}` : `a-${pair.ai}`,
        label: pair.distance.toFixed(2),
        state: "path",
        directed: false,
    }));

    return { entities, edges };
}

const distance = (p: Pt, q: Pt): number => Math.hypot(p[0] - q[0], p[1] - q[1]);

/**
 * The Hausdorff-distance generator.
 *
 * @param input `{ a, b }` – the two point sets.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: Pt[]; b?: Pt[] } | null) ?? {};
    const a: Pt[] = (task.a ?? [
        [0, 0],
        [4, 1],
        [2, 5],
        [7, 3],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const b: Pt[] = (task.b ?? [
        [1, 1],
        [5, 2],
        [3, 6],
        [8, 4],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);

    let step = 0;
    let directedAB = 0;
    let directedBA = 0;
    const pairs: Pair[] = [];

    const emit = (
        line: number,
        description: string,
        active: { set: "A" | "B"; index: number } | null = null,
        scanning: { set: "A" | "B"; index: number } | null = null,
        nearest: { set: "A" | "B"; index: number } | null = null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(a, b, active, scanning, nearest, pairs);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                pointsA: a.length,
                pointsB: b.length,
                directedAB,
                directedBA,
                symmetric: Math.max(directedAB, directedBA),
                ...extra,
            },
        };
    };

    yield emit(0, "Compute the directed and symmetric Hausdorff distances.");

    if (a.length === 0 || b.length === 0) {
        yield emit(7, "One point set is empty – the distance is reported as 0 by convention.");
        return;
    }

    for (let ai = 0; ai < a.length; ai += 1) {
        yield emit(1, `Directed A→B: find the nearest B for A${ai}.`, { set: "A", index: ai });

        let nearestDistance = Number.POSITIVE_INFINITY;
        let nearestIndex = -1;
        for (let bi = 0; bi < b.length; bi += 1) {
            const d = distance(a[ai] as Pt, b[bi] as Pt);
            if (d < nearestDistance) {
                nearestDistance = d;
                nearestIndex = bi;
            }
            yield emit(
                2,
                `d(A${ai}, B${bi}) = ${d.toFixed(3)}; nearest so far ${nearestDistance.toFixed(3)}.`,
                { set: "A", index: ai },
                { set: "B", index: bi },
                nearestIndex >= 0 ? { set: "B", index: nearestIndex } : null,
                { distance: d, nearest: nearestDistance },
            );
        }

        directedAB = Math.max(directedAB, nearestDistance);
        pairs.push({ from: "A", ai, bi: nearestIndex, distance: nearestDistance });
        yield emit(
            3,
            `h(A, B) is at least ${nearestDistance.toFixed(3)}; directed value now ${directedAB.toFixed(3)}.`,
            { set: "A", index: ai },
            null,
            { set: "B", index: nearestIndex },
            { nearest: nearestDistance },
        );
    }

    for (let bi = 0; bi < b.length; bi += 1) {
        yield emit(4, `Directed B→A: find the nearest A for B${bi}.`, { set: "B", index: bi });

        let nearestDistance = Number.POSITIVE_INFINITY;
        let nearestIndex = -1;
        for (let ai = 0; ai < a.length; ai += 1) {
            const d = distance(b[bi] as Pt, a[ai] as Pt);
            if (d < nearestDistance) {
                nearestDistance = d;
                nearestIndex = ai;
            }
            yield emit(
                5,
                `d(B${bi}, A${ai}) = ${d.toFixed(3)}; nearest so far ${nearestDistance.toFixed(3)}.`,
                { set: "B", index: bi },
                { set: "A", index: ai },
                nearestIndex >= 0 ? { set: "A", index: nearestIndex } : null,
                { distance: d, nearest: nearestDistance },
            );
        }

        directedBA = Math.max(directedBA, nearestDistance);
        pairs.push({ from: "B", ai: nearestIndex, bi, distance: nearestDistance });
        yield emit(
            6,
            `h(B, A) is at least ${nearestDistance.toFixed(3)}; directed value now ${directedBA.toFixed(3)}.`,
            { set: "B", index: bi },
            null,
            { set: "A", index: nearestIndex },
            { nearest: nearestDistance },
        );
    }

    yield emit(
        7,
        `Hausdorff distance = max(${directedAB.toFixed(3)}, ${directedBA.toFixed(3)}) = ${Math.max(directedAB, directedBA).toFixed(3)}.`,
        null,
        null,
        null,
        { answer: Math.max(directedAB, directedBA) },
    );
}

/** The Hausdorff-distance module, registered with the engine. */
const module: AlgorithmModule = {
    id: "hausdorff-distance",
    name: "Hausdorff Distance",
    category: "geometry",
    complexity: { time: "O(|A|·|B|)", space: "O(1)" },
    defaultInput: {
        a: [
            [0, 0],
            [4, 1],
            [2, 5],
            [7, 3],
        ],
        b: [
            [1, 1],
            [5, 2],
            [3, 6],
            [8, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "set hAB <- 0 and hBA <- 0",
        "for each point a in A",
        "scan every b in B and keep the nearest distance d(a, B)",
        "hAB <- max(hAB, d(a, B))",
        "for each point b in B",
        "scan every a in A and keep the nearest distance d(b, A)",
        "hBA <- max(hBA, d(b, A))",
        "answer <- max(hAB, hBA), the symmetric Hausdorff distance",
    ],
    education: {
        intuition:
            "Pick any point of A and walk to the closest point of B. The worst such walk over all of A measures how far A can be from B. Doing it both ways and keeping the larger number gives a symmetric mismatch measure: it is small exactly when every point of each set has a close partner in the other.",
        invariants: [
            "nearest is the minimum distance from the current outer point to the inner points seen so far.",
            "hAB is the maximum nearest distance over the A points already processed.",
            "Every recorded link joins an outer point to its true nearest neighbor in the other set.",
        ],
        correctness:
            "For a fixed a the inner loop examines every b, so it returns exactly min_b d(a,b). Taking the maximum over all a gives h(A,B) by definition, and the second pass gives h(B,A). The symmetric value is their maximum. No ordering or pairing constraint is involved, so the direct scan is exact.",
        complexityRationale:
            "Each ordered pair of points is compared once per direction, giving O(|A|·|B|) comparisons. Only the current best distance and index are stored, so extra space is constant. Faster methods use the Voronoi diagram of one set to answer each nearest-neighbor query in O(log |B|).",
        uses: [
            "Comparing point clouds and 3D scans",
            "Shape retrieval and template matching",
            "Measuring how well a sampled curve covers another",
        ],
        references: [
            "Hausdorff, F., Grundzüge der Mengenlehre, 1914",
            "Alt, H. and Guibas, L., 'Discrete geometric shapes: matching, interpolation, and approximation', Handbook of Computational Geometry",
            "de Berg, Cheong, van Kreveld, and Overmars, Computational Geometry: Algorithms and Applications, Springer",
        ],
        workedExample:
            "With A = (0,0), (4,1) and B = (1,1), (5,2): A0's nearest is B0 at distance 1.414, A1's nearest is B1 at distance 1.414, so h(A,B) = 1.414. B0's nearest is A0 at 1.414 and B1's nearest is A1 at 1.414, so h(B,A) = 1.414 and the symmetric distance is 1.414.",
    },
};

export default module;
