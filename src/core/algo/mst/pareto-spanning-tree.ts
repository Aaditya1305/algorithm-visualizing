/**
 * pareto-spanning-tree.ts – Biobjective (Pareto) Spanning Trees
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When every edge carries two weights, there is usually no single best
 * spanning tree: one tree is cheaper in the first objective, another in the
 * second. A tree is *Pareto optimal* (nondominated) when no other tree is at
 * least as good in both objectives and strictly better in one.
 *
 * This module enumerates every labeled spanning tree through Prüfer
 * sequences, evaluates both objective sums, and maintains the Pareto
 * frontier:
 *
 *   1. A Prüfer sequence of length n-2 encodes exactly one tree.
 *   2. Decode it into edges and sum both weights.
 *   3. Drop the tree if an existing frontier point dominates it.
 *   4. Otherwise insert it and delete every point it dominates.
 *
 * The frontier is the complete set of Pareto-optimal trees, including
 * unsupported ones that no weighted-sum scalarization would find.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^(V-2) · (V + P)) – exponential, exact
 *   Space: O(V + E + P) for the frontier
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges of the current tree are YELLOW (comparing).
 *   - A dominated tree flashes RED (swapped).
 *   - A tree that enters the frontier is GREEN (sorted).
 *   - The final frontier is summarized in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for small graphs; the frontier can be exponential in size.
 *   - Unsupported Pareto points are found, unlike a weighted-sum sweep.
 *   - Every tree in the frontier is a genuine spanning tree.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    w1: number;
    w2: number;
    sequence: number[];
}

function pruferToEdges(sequence: number[], n: number): Array<[number, number]> {
    const degree = Array<number>(n).fill(1);
    for (const x of sequence) degree[x] = (degree[x] as number) + 1;
    const result: Array<[number, number]> = [];
    for (const x of sequence) {
        let leaf = 0;
        while ((degree[leaf] as number) !== 1) leaf += 1;
        result.push([leaf, x]);
        degree[leaf] = (degree[leaf] as number) - 1;
        degree[x] = (degree[x] as number) - 1;
    }
    const rest: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (degree[i] === 1) rest.push(i);
    }
    result.push([rest[0] as number, rest[1] as number]);
    return result;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number, number]>;
        } | null) ?? {};
    const vertices = task.vertices ?? ["0", "1", "2", "3", "4"];
    const n = vertices.length;
    const edgeList: Array<[string, string, number, number]> = task.edges ?? [
        ["0", "1", 3, 8],
        ["0", "2", 6, 4],
        ["0", "3", 9, 2],
        ["0", "4", 2, 7],
        ["1", "2", 8, 3],
        ["1", "3", 4, 6],
        ["1", "4", 5, 5],
        ["2", "3", 7, 1],
        ["2", "4", 1, 9],
        ["3", "4", 6, 4],
    ];

    const indexOf = new Map(vertices.map((v, i) => [v, i]));
    const weight = new Map<string, [number, number]>();
    for (const [u, v, a, b] of edgeList) {
        const i = indexOf.get(u) as number;
        const j = indexOf.get(v) as number;
        weight.set(`${Math.min(i, j)}-${Math.max(i, j)}`, [a, b]);
    }

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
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
    const edges: VisualEdge[] = edgeList.map(([u, v, a, b], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `${a}/${b}`,
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let frontier: Point[] = [];
    let enumerated = 0;
    let dominated = 0;

    const paintTree = (tree: Array<[number, number]>, state: "comparing" | "sorted" | "swapped"): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
        for (const [i, j] of tree) {
            const edge = edges.find(
                (e) =>
                    (e.sourceId === `node-${vertices[i]}` && e.targetId === `node-${vertices[j]}`) ||
                    (e.sourceId === `node-${vertices[j]}` && e.targetId === `node-${vertices[i]}`),
            );
            if (edge) edge.state = state;
            const a = nodes.find((x) => x.id === `node-${vertices[i]}`);
            const b = nodes.find((x) => x.id === `node-${vertices[j]}`);
            if (a) a.state = state === "swapped" ? "error" : "visited";
            if (b) b.state = state === "swapped" ? "error" : "visited";
        }
    };

    const frontierText = (): string =>
        [...frontier]
            .sort((a, b) => a.w1 - b.w1 || a.w2 - b.w2)
            .map((p) => `${p.w1}:${p.w2}`)
            .join(";");

    const snap = (description: string, line: number): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            enumerated,
            frontier: frontier.length,
            dominated,
            points: frontierText(),
        },
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Biobjective spanning trees on ${n} vertices: each edge has two weights, so we keep every nondominated trade-off.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { enumerated: 0, frontier: 0, dominated: 0 },
    };
    step += 1;

    if (n < 2) {
        yield {
            stepNumber: step,
            entities: nodes.map((x) => ({ ...x })),
            edges: edges.map((e) => ({ ...e })),
            description: "A single vertex has one trivial spanning tree and one frontier point.",
            codeLineNumber: 5,
            layout: "graph",
            meta: { enumerated: 1, frontier: 1, dominated: 0, points: "0:0" },
        };
        return;
    }

    const length = n - 2;
    const sequence: number[] = Array<number>(Math.max(0, length)).fill(0);
    const total = n ** Math.max(0, length);

    for (let count = 0; count < total; count += 1) {
        enumerated += 1;
        const tree = pruferToEdges(sequence, n);

        paintTree(tree, "comparing");
        yield snap(`Prüfer sequence [${sequence.join(", ")}] decodes to a spanning tree.`, 1);
        step += 1;

        let w1 = 0;
        let w2 = 0;
        let valid = true;
        for (const [i, j] of tree) {
            const pair = weight.get(`${Math.min(i, j)}-${Math.max(i, j)}`);
            if (!pair) {
                valid = false;
                break;
            }
            w1 += pair[0];
            w2 += pair[1];
        }

        if (!valid) {
            yield snap(`Tree uses an edge that is not in the graph – discarded.`, 2);
            step += 1;
        } else {
            yield snap(`Objectives (${w1}, ${w2}).`, 2);
            step += 1;

            const isDominated = frontier.some((p) => p.w1 <= w1 && p.w2 <= w2);
            if (isDominated) {
                dominated += 1;
                paintTree(tree, "swapped");
                yield snap(`Dominated by an existing frontier point – discarded.`, 3);
                step += 1;
            } else {
                frontier = frontier.filter(
                    (p) => !(w1 <= p.w1 && w2 <= p.w2 && (w1 < p.w1 || w2 < p.w2)),
                );
                frontier.push({ w1, w2, sequence: [...sequence] });
                paintTree(tree, "sorted");
                yield snap(`Inserted into the frontier (${w1}, ${w2}); frontier size ${frontier.length}.`, 4);
                step += 1;
            }
        }

        // Advance the Prüfer sequence odometer.
        for (let i = length - 1; i >= 0; i -= 1) {
            if (sequence[i]! < n - 1) {
                sequence[i] = (sequence[i] as number) + 1;
                break;
            }
            sequence[i] = 0;
        }
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: ${frontier.length} Pareto-optimal spanning tree(s) out of ${enumerated}: ${frontierText()}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            enumerated,
            frontier: frontier.length,
            dominated,
            points: frontierText() as MetaValue,
        },
    };
}

const module: AlgorithmModule = {
    id: "pareto-spanning-tree",
    name: "Pareto Spanning Tree",
    category: "mst",
    complexity: { time: "O(V^(V-2) · (V + P))", space: "O(V + E + P)" },
    defaultInput: {
        vertices: ["0", "1", "2", "3", "4"],
        edges: [
            ["0", "1", 3, 8],
            ["0", "2", 6, 4],
            ["0", "3", 9, 2],
            ["0", "4", 2, 7],
            ["1", "2", 8, 3],
            ["1", "3", 4, 6],
            ["1", "4", 5, 5],
            ["2", "3", 7, 1],
            ["2", "4", 1, 9],
            ["3", "4", 6, 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "label the vertices and read each edge's two weights",
        "enumerate every spanning tree (decode a Prüfer sequence)",
        "compute the objective pair (sum w1, sum w2) for the tree",
        "discard the tree if a frontier point dominates it",
        "otherwise insert it and remove the points it dominates",
        "done: report the nondominated trade-off frontier",
    ],
    education: {
        intuition:
            "Two objectives cannot be minimized at once, so the answer is a set of trade-offs. Enumerating every spanning tree and keeping only the nondominated pairs yields the complete frontier, including points that a weighted-sum sweep would miss.",
        invariants: [
            "No frontier point dominates another.",
            "Every discarded tree is dominated by some frontier point at that moment.",
            "A Prüfer sequence always decodes to a spanning tree.",
        ],
        correctness:
            "Every spanning tree is generated exactly once by its Prüfer sequence. When a tree is discarded some frontier point dominates it, and domination is transitive, so it can never be Pareto optimal. When a tree is inserted all points it dominates are removed, keeping the invariant. At the end the frontier is exactly the set of nondominated objective pairs.",
        complexityRationale:
            "There are V^(V-2) labeled trees on V vertices, and each costs O(V) to decode and evaluate plus O(P) to compare against the frontier. Storing the frontier and the graph takes O(V+E+P) space.",
        uses: [
            "Designing networks that trade cost against latency",
            "Multi-criteria decision support in planning",
            "Teaching why scalarization misses unsupported optima",
        ],
        references: [
            "Ehrgott, Multicriteria Optimization, Springer 2005",
            "Hamacher and Ruhe, On Spanning Tree Problems with Multiple Objectives, Annals of OR 1994",
        ],
        workedExample:
            "On a triangle with edge pairs (1,5), (5,1), (3,3), the three spanning trees have pairs (6,6), (4,8), and (8,4). None dominates another, so all three are Pareto optimal.",
    },
};

export default module;
