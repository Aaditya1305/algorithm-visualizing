/**
 * natural-neighbor-interpolation-sibson.ts - Sibson natural neighbor interpolation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Natural neighbor interpolation assigns a weight to each data site based on
 * how much of its Voronoi cell would be stolen by inserting the query point.
 * Build the Voronoi cell of the query q among the sites plus q, intersect it
 * with each site's cell, and take the area of that overlap as the weight:
 *
 *   w_i = A_i / sum_j A_j,   result = sum_i w_i z_i
 *
 * These are the Sibson coordinates. They are positive, sum to one, reproduce
 * linear functions exactly, interpolate the data at the sites, and vary
 * continuously as q moves. No tuning parameters are involved, which makes the
 * method popular for scattered data interpolation.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) half-plane clips for n sites
 *   Space: O(n) polygons
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The query point q is PINK (pivot).
 *   - The site being processed is YELLOW (comparing).
 *   - Sites that already stole area are BLUE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Weights are non-negative and sum to one.
 *   - If q equals site i then w_i = 1.
 *   - Linear data z_i = a . s_i + b is reproduced exactly.
 */

import type {
    AlgorithmModule,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

interface Task {
    sites?: Pt[];
    values?: number[];
    query?: Pt;
}

/**
 * Clip a convex polygon by the half-plane a . x <= b.
 *
 * @param polygon Input polygon in order.
 * @param a Normal of the half-plane.
 * @param b Offset of the half-plane.
 * @returns The clipped polygon.
 */
function clip(polygon: Pt[], a: Pt, b: number): Pt[] {
    const output: Pt[] = [];
    for (let i = 0; i < polygon.length; i += 1) {
        const current = polygon[i] as Pt;
        const next = polygon[(i + 1) % polygon.length] as Pt;
        const fc = a[0] * current[0] + a[1] * current[1] - b;
        const fn = a[0] * next[0] + a[1] * next[1] - b;
        if (fc <= 0) output.push(current);
        if ((fc < 0 && fn > 0) || (fc > 0 && fn < 0)) {
            const t = fc / (fc - fn);
            output.push([
                current[0] + t * (next[0] - current[0]),
                current[1] + t * (next[1] - current[1]),
            ]);
        }
    }
    return output;
}

function area(polygon: Pt[]): number {
    let sum = 0;
    for (let i = 0; i < polygon.length; i += 1) {
        const a = polygon[i] as Pt;
        const b = polygon[(i + 1) % polygon.length] as Pt;
        sum += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(sum) / 2;
}

/**
 * The Sibson interpolation generator.
 *
 * @param input `{ sites, values, query }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const sites: Pt[] = (
        task.sites ?? [
            [0, 0],
            [3, 0],
            [0, 3],
            [3, 3],
            [1.5, 1.2],
        ]
    ).map(([x, y]) => [Number(x), Number(y)] as Pt);
    const values: number[] = task.values ?? sites.map((_, index) => index + 1);
    const query: Pt = task.query ?? [1.2, 1.4];

    const xs = [...sites.map((site) => site[0]), query[0]];
    const ys = [...sites.map((site) => site[1]), query[1]];
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const pad = Math.max(20, 4 * (maxX - minX + maxY - minY + 1));
    const box: Pt[] = [
        [minX - pad, minY - pad],
        [maxX + pad, minY - pad],
        [maxX + pad, maxY + pad],
        [minX - pad, maxY + pad],
    ];

    const cellFor = (target: Pt, others: Pt[]): Pt[] => {
        let polygon = box;
        for (const other of others) {
            if (other[0] === target[0] && other[1] === target[1]) continue;
            polygon = clip(
                polygon,
                [2 * (other[0] - target[0]), 2 * (other[1] - target[1])],
                other[0] * other[0] +
                    other[1] * other[1] -
                    (target[0] * target[0] + target[1] * target[1]),
            );
            if (polygon.length === 0) break;
        }
        return polygon;
    };

    const cells: Pt[][] = sites.map((site, index) =>
        cellFor(site, sites.filter((_, other) => other !== index)),
    );
    const queryCell = cellFor(query, sites);
    const stolen: number[] = sites.map((site, index) =>
        area(
            clip(
                cells[index] ?? [],
                [2 * (site[0] - query[0]), 2 * (site[1] - query[1])],
                site[0] * site[0] +
                    site[1] * site[1] -
                    (query[0] * query[0] + query[1] * query[1]),
            ),
        ),
    );
    const sumStolen = stolen.reduce((sum, value) => sum + value, 0) || 1;
    const weights = stolen.map((value) => value / sumStolen);
    const result = weights.reduce((sum, weight, index) => sum + weight * (values[index] ?? 0), 0);
    const queryArea = area(queryCell);

    let step = 0;
    let active = -1;
    let runningSum = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sites.map((site, index) => ({
            id: `s-${index}`,
            type: "node" as const,
            label: `S${index}`,
            value: [site[0], site[1]],
            state:
                index === active
                    ? "comparing"
                    : stolen[index] && index <= active
                      ? "highlight"
                      : "idle",
            x: site[0] * 40,
            y: -site[1] * 40,
            width: 0,
            height: 0,
            metadata: { kind: "site", index, x: site[0], y: site[1], value: values[index] ?? 0 },
        }));
        entities.push({
            id: "q",
            type: "node" as const,
            label: "q",
            value: [query[0], query[1]],
            state: "pivot",
            x: query[0] * 40,
            y: -query[1] * 40,
            width: 0,
            height: 0,
            metadata: { kind: "query", x: query[0], y: query[1] },
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                siteCount: sites.length,
                queryX: query[0],
                queryY: query[1],
                queryArea,
                sumStolen,
                result,
                weights,
                stolen,
                ...extra,
            },
        };
    };

    yield frame(0, `Interpolate at q = (${query[0]}, ${query[1]}) from ${sites.length} sites.`);

    for (let index = 0; index < sites.length; index += 1) {
        active = index;
        yield frame(
            1,
            `Voronoi cell of S${index} has area ${area(cells[index] ?? []).toFixed(4)}.`,
            { index, cellArea: area(cells[index] ?? []) },
        );
    }

    active = -1;
    yield frame(2, `Voronoi cell of q has area ${queryArea.toFixed(4)}.`, { cellArea: queryArea });

    for (let index = 0; index < sites.length; index += 1) {
        active = index;
        yield frame(
            3,
            `Clip the cell of S${index} by the bisector between q and S${index}.`,
            { index },
        );
        runningSum += stolen[index] ?? 0;
        yield frame(
            4,
            `Stolen area A${index} = ${(stolen[index] ?? 0).toFixed(4)}; running sum ${runningSum.toFixed(4)}.`,
            { index, stolenArea: stolen[index] ?? 0, runningSum },
        );
    }

    active = -1;
    yield frame(5, `Normalize: weights ${weights.map((weight) => weight.toFixed(3)).join(", ")}.`, {
        weights,
    });
    yield frame(
        6,
        `Result = ${result.toFixed(6)} from values ${values.map((value) => value.toFixed(2)).join(", ")}.`,
        { answer: result, weightsFinal: weights },
    );
}

/** The Sibson interpolation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "natural-neighbor-interpolation-sibson",
    name: "Natural Neighbor Interpolation (Sibson)",
    category: "geometry",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        sites: [
            [0, 0],
            [3, 0],
            [0, 3],
            [3, 3],
            [1.5, 1.2],
        ],
        values: [1, 2, 3, 4, 5],
        query: [1.2, 1.4],
    },
    visualType: "point",
    run,
    pseudocode: [
        "place the query q among the sites",
        "for each site i, clip its Voronoi cell against every other site",
        "build the Voronoi cell of q the same way",
        "clip cell i once more by the bisector between q and i",
        "record the stolen area A_i of the overlap",
        "normalize w_i <- A_i / sum A",
        "return the weighted average of the site values",
    ],
    education: {
        intuition:
            "Imagine dropping q into the Voronoi diagram of the sites. It carves out a new cell for itself, taking a bite from each neighbor's cell. A site that loses a big bite is close by and should influence the answer strongly; a site that loses almost nothing barely matters. Using the stolen areas as weights gives a smooth, parameter-free blend that honors the data exactly at the sites.",
        invariants: [
            "The stolen regions partition the Voronoi cell of q, so the weights sum to one.",
            "Every stolen area is non-negative, so every weight is non-negative.",
            "If q coincides with a site, that site's stolen area is its whole cell and its weight is one.",
        ],
        correctness:
            "For a point x in the cell of q, x is closer to q than to every site. Assign x to the site i that is nearest to it. Then x lies in the cell of i and also in the half-plane closer to q than to i, so the stolen regions are disjoint and cover the cell of q. Their normalized areas are therefore a convex combination of the site values. Because each A_i is a continuous function of q and reproduces linear functions (a standard property of Sibson coordinates following from the additivity of Voronoi areas), the interpolant is continuous and has linear precision.",
        complexityRationale:
            "Each Voronoi cell is obtained by clipping a convex polygon against n - 1 half-planes, and there are n cells plus one query cell, giving O(n^2) clipping steps. A clip touches every polygon vertex, so the total work is O(n^2) for small n. The polygons hold O(n) vertices each, so space is O(n).",
        uses: [
            "Interpolating scattered measurements onto a regular grid",
            "Terrain and bathymetry surface reconstruction",
            "Finite element data transfer between meshes",
            "Filling gaps in sensor networks without tuning parameters",
        ],
        references: [
            "Sibson, R., 'A brief description of natural neighbour interpolation', in Interpreting Multivariate Data, Wiley, 1981",
            "Watson, D. F., 'Computing the n-dimensional Delaunay tessellation with application to Voronoi polytopes', The Computer Journal 24, 1981",
            "Sukumar, N., 'Construction of polygonal interpolants: a maximum entropy approach', International Journal for Numerical Methods in Engineering 61, 2004",
        ],
        workedExample:
            "Take two sites S0 = (0, 0) and S1 = (4, 0) with values 0 and 4, and query q = (1, 0). The cell of q among the three points is the strip between x = 0.5 (bisector with S0) and x = 2.5 (bisector with S1), and the stolen area from S0 is the strip from 0.5 to 2 while the stolen area from S1 is the strip from 2 to 2.5. Normalizing gives weights 3/4 and 1/4, so the result is 1, the value of the linear function z = x reproduced exactly.",
    },
};

export default module;
