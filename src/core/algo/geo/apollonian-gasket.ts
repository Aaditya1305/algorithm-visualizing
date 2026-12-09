/**
 * apollonian-gasket.ts – Apollonian Gasket (Descartes circle theorem)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Packs circles into the curvilinear gaps between four mutually tangent
 * circles. Curvature k is one over the signed radius, with the enclosing
 * circle counted as negative. Descartes' theorem gives the curvature of the
 * fourth circle tangent to three known ones:
 *
 *   k4 = k1 + k2 + k3 ± 2·sqrt(k1k2 + k2k3 + k3k1).
 *
 * The new center is the point whose distance to circle i is |r4 + r_i|,
 * solved by trilateration. Each accepted circle creates three new triples,
 * so the gasket grows breadth first until a depth or radius limit stops it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C^2) per snapshot from the pairwise tangency check, C circles
 *   Space: O(C) for the circles plus O(C) queued triples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The triple under consideration is YELLOW (comparing).
 *   - Freshly accepted circles are GREEN (sorted).
 *   - Tangency edges connect circles that touch.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every four mutually tangent circles satisfy Descartes' identity.
 *   - Exactly one seeded circle has negative curvature, the outer boundary.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Circle {
    k: number;
    cx: number;
    cy: number;
    depth: number;
}

interface Point {
    x: number;
    y: number;
}

function isTangent(a: Circle, b: Circle): boolean {
    const expected = Math.abs(1 / a.k + 1 / b.k);
    const actual = Math.hypot(a.cx - b.cx, a.cy - b.cy);
    return Math.abs(actual - expected) <= 1e-6 * Math.max(1, expected);
}

function descartes(k1: number, k2: number, k3: number): [number, number] {
    const sum = k1 + k2 + k3;
    const product = k1 * k2 + k2 * k3 + k3 * k1;
    const root = Math.sqrt(Math.max(product, 0));
    return [sum + 2 * root, sum - 2 * root];
}

function trilaterate(c1: Circle, c2: Circle, c3: Circle, r4: number): Point | null {
    const d1 = Math.abs(1 / c1.k + r4);
    const d2 = Math.abs(1 / c2.k + r4);
    const d3 = Math.abs(1 / c3.k + r4);

    const a1 = 2 * (c2.cx - c1.cx);
    const b1 = 2 * (c2.cy - c1.cy);
    const e1 =
        d1 * d1 - d2 * d2 + c2.cx * c2.cx + c2.cy * c2.cy - c1.cx * c1.cx - c1.cy * c1.cy;
    const a2 = 2 * (c3.cx - c1.cx);
    const b2 = 2 * (c3.cy - c1.cy);
    const e2 =
        d1 * d1 - d3 * d3 + c3.cx * c3.cx + c3.cy * c3.cy - c1.cx * c1.cx - c1.cy * c1.cy;

    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-12) return null;
    return {
        x: (e1 * b2 - e2 * b1) / det,
        y: (a1 * e2 - a2 * e1) / det,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxDepth?: number; minRadius?: number } | null) ?? {};
    const maxDepth = Math.min(Math.max(task.maxDepth ?? 3, 0), 6);
    const minRadius = Math.max(task.minRadius ?? 0.15, 0.02);

    const spread = 2 / Math.sqrt(3);
    const circles: Circle[] = [
        { k: 3 - 2 * Math.sqrt(3), cx: 0, cy: 0, depth: 0 },
        { k: 1, cx: spread * Math.cos(Math.PI / 2), cy: spread * Math.sin(Math.PI / 2), depth: 0 },
        {
            k: 1,
            cx: spread * Math.cos((7 * Math.PI) / 6),
            cy: spread * Math.sin((7 * Math.PI) / 6),
            depth: 0,
        },
        {
            k: 1,
            cx: spread * Math.cos((11 * Math.PI) / 6),
            cy: spread * Math.sin((11 * Math.PI) / 6),
            depth: 0,
        },
    ];
    const scale = 60;
    let step = 0;

    const snapshot = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue>,
        triple: number[] = [],
        final = false,
    ): VisualFrame => {
        const entities: VisualEntity[] = circles.map((circle, index) => ({
            id: `c-${index}`,
            type: "node" as const,
            label: circle.k.toFixed(2),
            value: { curvature: circle.k, radius: 1 / circle.k },
            state: states.get(index) ?? (index === 0 ? "unvisited" : "idle"),
            x: circle.cx * scale + 260,
            y: -circle.cy * scale + 260,
            width: Math.abs(1 / circle.k) * scale,
            height: Math.abs(1 / circle.k) * scale,
            metadata: { curvature: circle.k, radius: 1 / circle.k, depth: circle.depth },
        }));

        const edges: VisualEdge[] = [];
        for (let i = 0; i < circles.length; i += 1) {
            for (let j = i + 1; j < circles.length; j += 1) {
                const a = circles[i];
                const b = circles[j];
                if (!a || !b || !isTangent(a, b)) continue;
                edges.push({
                    id: `t-${i}-${j}`,
                    sourceId: `c-${i}`,
                    targetId: `c-${j}`,
                    label: "",
                    state: final
                        ? "sorted"
                        : triple.includes(i) && triple.includes(j)
                          ? "comparing"
                          : "idle",
                    directed: false,
                });
            }
        }

        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "point",
            meta,
        };
    };

    yield snapshot(new Map(), "Seed four mutually tangent circles; the enclosing circle has negative curvature.", 0, {
        count: circles.length,
    });

    const queue: number[][] = [];
    const seenTriples = new Set<string>();
    const pushTriple = (a: number, b: number, c: number): void => {
        const key = [a, b, c].sort((x, y) => x - y).join("-");
        if (seenTriples.has(key)) return;
        seenTriples.add(key);
        queue.push([a, b, c]);
    };
    for (let a = 0; a < 4; a += 1) {
        for (let b = a + 1; b < 4; b += 1) {
            for (let c = b + 1; c < 4; c += 1) pushTriple(a, b, c);
        }
    }

    const outer = circles[0];
    const outerRadius = outer ? -1 / outer.k : 1;

    while (queue.length > 0) {
        const triple = queue.shift() ?? [];
        const i = triple[0] ?? 0;
        const j = triple[1] ?? 0;
        const l = triple[2] ?? 0;
        const c1 = circles[i];
        const c2 = circles[j];
        const c3 = circles[l];
        if (!c1 || !c2 || !c3) continue;

        const highlight = new Map<number, EntityState>([
            [i, "comparing"],
            [j, "comparing"],
            [l, "comparing"],
        ]);
        yield snapshot(
            highlight,
            `Apply Descartes to circles ${i}, ${j}, ${l}.`,
            1,
            { triple: `${i}-${j}-${l}` },
            triple,
        );

        for (const k4 of descartes(c1.k, c2.k, c3.k)) {
            if (!Number.isFinite(k4) || k4 <= 0) continue;
            const r4 = 1 / k4;
            yield snapshot(
                highlight,
                `Candidate curvature ${k4.toFixed(4)} (radius ${r4.toFixed(4)}).`,
                2,
                { curvature: k4 },
                triple,
            );

            const center = trilaterate(c1, c2, c3, r4);
            if (!center) continue;
            yield snapshot(
                highlight,
                `Candidate center (${center.x.toFixed(3)}, ${center.y.toFixed(3)}).`,
                3,
                { x: center.x, y: center.y },
                triple,
            );

            if (r4 < minRadius) continue;
            const depth = Math.max(c1.depth, c2.depth, c3.depth) + 1;
            if (depth > maxDepth) continue;
            if (outer && Math.hypot(center.x - outer.cx, center.y - outer.cy) + r4 > outerRadius + 1e-6) {
                continue;
            }
            const duplicate = circles.some(
                (circle) =>
                    Math.abs(circle.k - k4) < 1e-6 &&
                    Math.hypot(circle.cx - center.x, circle.cy - center.y) < 1e-6,
            );
            if (duplicate) continue;

            circles.push({ k: k4, cx: center.x, cy: center.y, depth });
            const index = circles.length - 1;
            yield snapshot(
                new Map([[index, "sorted"]]),
                `Accept circle ${index} with radius ${r4.toFixed(4)} at depth ${depth}.`,
                4,
                { radius: r4, depth, count: circles.length },
                triple,
            );

            pushTriple(i, j, index);
            pushTriple(i, l, index);
            pushTriple(j, l, index);
            yield snapshot(
                new Map([[index, "sorted"]]),
                `Queue three triples; ${queue.length} pending.`,
                5,
                { queued: queue.length },
                triple,
            );
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < circles.length; i += 1) finalStates.set(i, "sorted");
    yield snapshot(finalStates, `Gasket complete with ${circles.length} circles.`, 6, {
        count: circles.length,
    }, [], true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Four mutually tangent circles are tightly coupled: once three are fixed, the fourth is forced up to a choice of the inner or outer solution. Descartes' theorem turns that relation into arithmetic on curvatures, and the center follows by intersecting the three tangency distances. Repeating the construction in every new gap fills the gasket.",
        invariants: [
            "Curvature is the reciprocal of the signed radius; the enclosing circle is negative.",
            "Any four mutually tangent circles satisfy (sum k)^2 = 2 * sum k^2.",
            "Accepted circles lie inside the enclosing circle and above the radius limit.",
        ],
        correctness:
            "Descartes' theorem is an exact algebraic identity for four mutually tangent circles, so each computed curvature is correct for its parent triple. Trilateration recovers the unique center at the prescribed distances. Rejecting duplicates, out-of-bounds circles, and circles below the limit only prunes the infinite gasket; every remaining gap is eventually queued from its three bounding circles, so the generated set is a finite prefix of the true gasket.",
        complexityRationale:
            "Each snapshot compares all circle pairs to draw tangency edges, costing O(C^2) for C circles. The queue and circle list each hold O(C) entries, and the depth and radius limits bound C.",
        uses: [
            "Generating decorative circle packings",
            "Illustrating curvature identities in geometry",
            "A playground for recursive tangency constraints",
        ],
        references: [
            "Descartes, Correspondence, 1643",
            "Soddy, The Kiss Precise, Nature, 1936",
            "Graham, Knuth, Patashnik, Concrete Mathematics, Chapter 2",
        ],
        workedExample:
            "Three unit circles have curvatures 1, 1, 1. The enclosing circle satisfies k4 = 3 - 2·sqrt(3) ≈ -0.464, with radius about 2.155, while the small central gap circle has k4 = 3 + 2·sqrt(3) ≈ 6.464 and radius about 0.155.",
    },
    id: "apollonian-gasket",
    name: "Apollonian Gasket",
    category: "geometry",
    complexity: { time: "O(C^2) per snapshot", space: "O(C)" },
    defaultInput: { maxDepth: 3, minRadius: 0.15 },
    visualType: "graph",
    run,
    pseudocode: [
        "start: seed four mutually tangent circles, outer one with negative curvature",
        "k4 <- k1 + k2 + k3 ± 2*sqrt(k1 k2 + k2 k3 + k3 k1)  // Descartes",
        "place the new center at distance |1/k4 + 1/ki| from each tangent circle",
        "discard the solution that duplicates an existing circle",
        "keep circles inside the enclosing circle and above the radius threshold",
        "push each accepted circle as a new triple with its two neighbors",
        "done: report the generated gasket circles",
    ],
};

export default module;
