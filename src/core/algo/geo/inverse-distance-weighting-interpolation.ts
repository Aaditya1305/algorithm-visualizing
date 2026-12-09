/**
 * inverse-distance-weighting-interpolation.ts – Inverse Distance Weighting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Estimates a value at a query point from scattered samples. Each sample is
 * weighted by one over its distance to the query raised to a power, and the
 * estimate is the weighted average:
 *
 *   f(q) = Σ (w_i · v_i) / Σ w_i,   w_i = 1 / |q - p_i|^power.
 *
 * A larger power makes the estimate more local. When the query coincides with
 * a sample the distance is zero and that sample's value is returned exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one distance and weight per sample
 *   Space: O(1) – two accumulators
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sample being weighted is YELLOW (comparing).
 *   - The query is PINK (highlight).
 *   - Connector edges carry the current weight.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The estimate always lies between the smallest and largest sample value.
 *   - The estimate is exact at any sample location.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function node(id: string, p: Pt, state: EntityState, label: string, value: number): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value,
        state,
        x: p[0] * 50 + 120,
        y: -p[1] * 50 + 240,
        width: 0,
        height: 0,
        metadata: { x: p[0], y: p[1] },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { points?: Pt[]; values?: number[]; query?: Pt; power?: number } | null) ?? {};
    const points: Pt[] = task.points ?? [
        [0, 0],
        [4, 0],
        [0, 4],
        [4, 4],
    ];
    const values = task.values ?? [1, 2, 3, 4];
    const query: Pt = task.query ?? [1, 1];
    const power = Math.max(task.power ?? 2, 0.5);
    const n = points.length;
    let step = 0;

    const makeEntities = (active: number, extra: VisualEntity[] = []): VisualEntity[] => [
        node("q", query, "highlight", "q", 0),
        ...points.map((p, i) => node(`p-${i}`, p, i === active ? "comparing" : "idle", `v${i}=${values[i] ?? 0}`, values[i] ?? 0)),
        ...extra,
    ];

    const makeEdges = (active: number, weights: number[]): VisualEdge[] =>
        points.map((_, i) => ({
            id: `e-q-${i}`,
            sourceId: "q",
            targetId: `p-${i}`,
            label: i === active && weights[i] !== undefined ? weights[i].toFixed(3) : "",
            state: i === active ? "comparing" : "idle",
            directed: false,
        }));

    const emit = (
        active: number,
        weights: number[],
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | null>,
        extra: VisualEntity[] = [],
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeEntities(active, extra),
        edges: makeEdges(active, weights),
        description,
        codeLineNumber,
        layout: "point",
        meta,
    });

    yield emit(-1, [], `Interpolate at (${query}) from ${n} sample point(s).`, 0, { samples: n });
    if (n === 0) {
        yield emit(-1, [], "No samples – the estimate is 0.", 6, { estimate: 0 });
        return;
    }

    let totalWeight = 0;
    let weightedSum = 0;
    const weights: number[] = [];
    yield emit(-1, weights, "Accumulators start at zero.", 1, { totalWeight, weightedSum });

    for (let i = 0; i < n; i += 1) {
        const p = points[i] ?? [0, 0];
        const distance = Math.hypot(query[0] - p[0], query[1] - p[1]);
        yield emit(i, weights, `Distance to sample ${i} is ${distance.toFixed(4)}.`, 2, {
            distance,
        });

        yield emit(
            i,
            weights,
            distance === 0 ? "Distance is zero, so return this sample exactly." : "Distance is nonzero, so continue.",
            3,
            { distance },
        );
        if (distance === 0) {
            yield emit(i, weights, `Exact hit: estimate = ${values[i] ?? 0}.`, 6, {
                estimate: values[i] ?? 0,
            });
            return;
        }

        const weight = 1 / distance ** power;
        weights[i] = weight;
        yield emit(i, weights, `Weight = 1 / ${distance.toFixed(4)}^${power} = ${weight.toFixed(5)}.`, 4, {
            weight,
        });

        weightedSum += weight * (values[i] ?? 0);
        totalWeight += weight;
        yield emit(i, weights, `Running sum ${weightedSum.toFixed(4)}, weight ${totalWeight.toFixed(4)}.`, 5, {
            weightedSum,
            totalWeight,
        });
    }

    const estimate = weightedSum / totalWeight;
    yield emit(-1, weights, `Estimate = ${weightedSum.toFixed(4)} / ${totalWeight.toFixed(4)} = ${estimate.toFixed(5)}.`, 6, {
        estimate,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Nearby samples should matter more than distant ones. Inverse distance weighting expresses that with a weight that blows up as distance shrinks, then averages the sample values under those weights. Raising the power sharpens the focus on the nearest points.",
        invariants: [
            "Every weight is positive for a nonzero distance.",
            "The estimate is a convex combination of the sample values.",
            "A zero distance short-circuits to that sample's value.",
        ],
        correctness:
            "Dividing the weighted sum by the total weight normalizes the coefficients to sum to one, so the result is a convex combination and therefore lies within the value range. At a sample location the zero-distance rule returns the stored value, matching the limit of the formula as the weight there dominates. For any other query each term is computed exactly from the Euclidean distances.",
        complexityRationale:
            "Each sample needs one distance, one power, and two accumulator updates, all constant work, for O(n) time. Only scalars and a weight list are retained, so the auxiliary space is O(1) apart from the output frames.",
        uses: [
            "Scattered sensor interpolation",
            "Terrain and elevation surface estimates",
            "Fast baseline for spatial regression",
        ],
        references: [
            "Shepard, A two-dimensional interpolation function for irregularly-spaced data, ACM 1968",
            "Franke, Scattered data interpolation: tests of some methods, 1982",
        ],
        workedExample:
            "With unit-weight samples (0,0)=1, (4,0)=2, (0,4)=3, (4,4)=4 and query (1,1), the distances are sqrt2, sqrt10, sqrt10, sqrt18. At power 2 the nearest sample dominates and the estimate is about 1.62, between 1 and 4.",
    },
    id: "inverse-distance-weighting-interpolation",
    name: "Inverse Distance Weighting",
    category: "geometry",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        points: [
            [0, 0],
            [4, 0],
            [0, 4],
            [4, 4],
        ],
        values: [1, 2, 3, 4],
        query: [1, 1],
        power: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start: read sample points p_i with values v_i and query q",
        "totalWeight <- 0; weightedSum <- 0",
        "for each sample i: d_i <- distance(q, p_i)",
        "if d_i = 0: return v_i immediately",
        "w_i <- 1 / d_i^power",
        "weightedSum <- weightedSum + w_i * v_i; totalWeight <- totalWeight + w_i",
        "answer <- weightedSum / totalWeight",
    ],
};

export default module;
