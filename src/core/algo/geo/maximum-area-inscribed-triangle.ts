/**
 * maximum-area-inscribed-triangle.ts – Largest Triangle in a Convex Polygon
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a point set, take its convex hull and find the triangle of maximum area
 * whose three corners are polygon vertices. This is the classic Dobkin–Snyder
 * rotating-calipers algorithm:
 *
 *   for each base vertex i:
 *     k <- i + 2
 *     for each j from i + 1:
 *       while area(i, j, k + 1) >= area(i, j, k): k <- k + 1
 *       best <- max(best, area(i, j, k))
 *
 * For fixed i and j the area is unimodal in k on a convex polygon, and the
 * optimal k never moves backward as j advances, so the inner loop is amortized
 * O(n) and the whole scan is O(n²). A triangle's area is
 *
 *   area(A, B, C) = |(B - A) × (C - A)| / 2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) after the O(n log n) convex hull
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Polygon vertices are nodes joined by the boundary edges.
 *   - The current triangle is drawn with PATH edges.
 *   - The base vertices i, j are YELLOW (comparing) and k is PINK (highlight).
 *   - The best triangle found is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A maximum-area inscribed triangle always uses polygon vertices, so
 *     restricting to the hull loses nothing.
 *   - For a fixed base, the third vertex slides monotonically around the hull.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

/** Twice the signed area of triangle abc. */
function cross(area: Pt, b: Pt, c: Pt): number {
    return (b[0] - area[0]) * (c[1] - area[1]) - (b[1] - area[1]) * (c[0] - area[0]);
}

/** Monotone-chain convex hull (counter-clockwise, no collinear points). */
function convexHull(points: Pt[]): Pt[] {
    const sorted = points
        .map((p) => [p[0], p[1]] as Pt)
        .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    if (sorted.length < 3) {
        return sorted;
    }
    const build = (seq: Pt[]): Pt[] => {
        const stack: Pt[] = [];
        for (const point of seq) {
            while (
                stack.length >= 2 &&
                cross(stack[stack.length - 2] as Pt, stack[stack.length - 1] as Pt, point) <= 0
            ) {
                stack.pop();
            }
            stack.push(point);
        }
        return stack;
    };
    const lower = build(sorted);
    const upper = build([...sorted].reverse());
    lower.pop();
    upper.pop();
    return [...lower, ...upper];
}

/**
 * Build nodes and edges for a frame.
 *
 * @param polygon The convex polygon vertices.
 * @param triple The current triangle indices, if any.
 * @param states Optional vertex index → state overrides.
 * @returns Polygon nodes with boundary edges and the triangle edges.
 */
function makeEntities(
    polygon: Pt[],
    triple: [number, number, number] | null,
    states: Map<number, EntityState> = new Map(),
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = polygon.map(([x, y], index) => ({
        id: `pt-${index}`,
        type: "node" as const,
        label: String(index),
        value: [x, y],
        state: states.get(index) ?? "idle",
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index, x, y },
    }));

    const edges: VisualEdge[] = polygon.map((_, index) => ({
        id: `pe-${index}`,
        sourceId: `pt-${index}`,
        targetId: `pt-${(index + 1) % polygon.length}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    if (triple) {
        for (let e = 0; e < 3; e += 1) {
            const a = triple[e] as number;
            const b = triple[(e + 1) % 3] as number;
            edges.push({
                id: `tri-${e}`,
                sourceId: `pt-${a}`,
                targetId: `pt-${b}`,
                label: "",
                state: "path",
                directed: false,
            });
        }
    }

    return { entities, edges };
}

/**
 * The Maximum-Area Inscribed Triangle generator.
 *
 * @param input `{ points }` – polygon or point set.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[] } | null) ?? {};
    const raw: Pt[] = (task.points ?? [
        [0, 0],
        [6, 0],
        [8, 3],
        [6, 6],
        [0, 6],
        [-2, 3],
    ]).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const polygon = convexHull(raw);
    const n = polygon.length;
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        triple: [number, number, number] | null,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | boolean | number[]> = {},
    ): VisualFrame => {
        const { entities, edges } = makeEntities(polygon, triple, states);
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta: { vertices: n, ...meta },
        };
    };

    if (n < 3) {
        yield emit("Fewer than three hull vertices – no triangle exists.", 7, null, new Map(), {
            area: 0,
        });
        return;
    }

    yield emit(`Convex hull of ${raw.length} points has ${n} vertices in counter-clockwise order.`, 0, null, new Map(), {
        area: 0,
    });
    yield emit("No triangle tested yet, so best = 0.", 1, [0, 1, 2], new Map(), { best: 0, area: 0 });

    let best = 0;
    let bestTriple: [number, number, number] = [0, 1, 2];

    for (let i = 0; i < n; i += 1) {
        yield emit(`Fix first vertex i = ${i}.`, 2, null, new Map([[i, "comparing"]]), { best, i });

        let k = i + 2;
        for (let j = i + 1; j < n - 1; j += 1) {
            if (k <= j) {
                k = j + 1;
            }
            yield emit(`Fix second vertex j = ${j}.`, 3, [i, j, k], new Map([[i, "comparing"], [j, "comparing"], [k, "highlight"]]), {
                best,
                i,
                j,
                k,
            });

            while (k + 1 < n) {
                const current = Math.abs(cross(polygon[i] as Pt, polygon[j] as Pt, polygon[k] as Pt)) / 2;
                const next = Math.abs(cross(polygon[i] as Pt, polygon[j] as Pt, polygon[k + 1] as Pt)) / 2;
                if (next < current) {
                    break;
                }
                k += 1;
                yield emit(
                    `Area keeps growing with k = ${k}: ${next.toFixed(3)} ≥ ${current.toFixed(3)}.`,
                    4,
                    [i, j, k],
                    new Map([[i, "comparing"], [j, "comparing"], [k, "highlight"]]),
                    { best, i, j, k, area: Number(next.toFixed(6)) },
                );
            }

            const area = Math.abs(cross(polygon[i] as Pt, polygon[j] as Pt, polygon[k] as Pt)) / 2;
            if (area > best) {
                best = area;
                bestTriple = [i, j, k];
                yield emit(
                    `New best triangle (${i}, ${j}, ${k}) with area ${best.toFixed(3)}.`,
                    5,
                    bestTriple,
                    new Map(bestTriple.map((v) => [v, "sorted"] as [number, EntityState])),
                    { best: Number(best.toFixed(6)), area: Number(best.toFixed(6)) },
                );
            }
        }
    }

    yield emit("All bases scanned; k advanced monotonically, so the scan stayed quadratic.", 6, bestTriple, new Map(bestTriple.map((v) => [v, "sorted"] as [number, EntityState])), {
        best: Number(best.toFixed(6)),
        area: Number(best.toFixed(6)),
    });

    yield emit(
        `Answer: maximum inscribed triangle area = ${best.toFixed(3)} on vertices (${bestTriple.join(", ")}).`,
        7,
        bestTriple,
        new Map(bestTriple.map((v) => [v, "sorted"] as [number, EntityState])),
        { best: Number(best.toFixed(6)), area: Number(best.toFixed(6)) },
    );
}

/** The Maximum-Area Inscribed Triangle module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-area-inscribed-triangle",
    name: "Maximum-Area Inscribed Triangle",
    category: "geometry",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: {
        points: [
            [0, 0],
            [6, 0],
            [8, 3],
            [6, 6],
            [0, 6],
            [-2, 3],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "given the vertices of a convex polygon in order",
        "best <- 0",
        "for each first vertex i",
        "for each second vertex j after i",
        "advance k while the triangle area keeps growing",
        "record (i, j, k) if its area beats best",
        "k never moves backward as j grows, so each vertex is advanced at most n times",
        "answer <- the largest inscribed triangle area",
    ],
    education: {
        intuition:
            "Fix one side of the triangle. As the third corner slides around a convex polygon, the area first rises and then falls – it is unimodal. So two fingers can chase the peak: as the base rotates, the peak only moves forward. That monotone chase is the rotating-calipers idea.",
        invariants: [
            "The polygon is convex, so for fixed i and j the area is unimodal in k.",
            "The optimal k for (i, j) is at least the optimal k for (i, j-1).",
            "best is the maximum area over all triples already examined.",
        ],
        correctness:
            "For each base (i, j) the while loop stops at a local maximum of the unimodal area function, which is the global maximum for that base. Because k is monotone across j, no candidate is skipped when the pointer carries over. Enumerating all bases therefore examines the optimum for every base, and taking the maximum yields the global maximum.",
        complexityRationale:
            "The outer loop runs n times; for each i, j runs O(n) times and k advances at most n times across the whole inner loop. That is O(n²) triangle evaluations. The convex hull costs O(n log n) beforehand and uses O(n) space.",
        uses: [
            "Largest fitting triangle in a cross-section",
            "Collision and clearance estimation with three support points",
            "A building block for maximum-volume inscribed simplices",
        ],
        references: [
            "Dobkin, D. and Snyder, L., 'On a general method for maximizing and minimizing among certain geometric problems', FOCS 1979",
            "Toussaint, G., 'Solving geometric problems with the rotating calipers', MELECON 1983",
            "O'Rourke, J., Computational Geometry in C, Cambridge University Press",
        ],
        workedExample:
            "For the regular-ish hexagon, the maximum triangle is roughly half the hexagon's area: the algorithm finds vertices spaced two apart, e.g. (0, 1, 3), and the pointer scan confirms no other third vertex for that base does better.",
    },
};

export default module;
