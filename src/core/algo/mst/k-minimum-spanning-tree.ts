/**
 * k-minimum-spanning-tree.ts – k-MST by Exact Subset Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The k-MST problem asks for the minimum-weight tree that spans exactly k of
 * the vertices (equivalently, a connected k-vertex subgraph). It is NP-hard,
 * unlike the ordinary MST. On small graphs it can be solved exactly:
 *
 *   1. Enumerate every k-vertex subset S.
 *   2. Keep the edges with both endpoints in S.
 *   3. Run Kruskal on that induced subgraph.
 *   4. If S becomes connected, its MST weight is a candidate.
 *   5. Return the best candidate over all subsets.
 *
 * This is a branch-free exact algorithm suited to visualization: every subset
 * is a concrete hypothesis that is either connected or discarded.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(C(V,k) · E log E) – exponential in k
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices of the current subset are ORANGE (comparing).
 *   - The induced edge under test is YELLOW (comparing).
 *   - Accepted Kruskal edges are GREEN (sorted), rejected ones RED (swapped).
 *   - The best tree so far is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for the fixed k, at the price of exponential time.
 *   - Running ordinary Kruskal inside each subset keeps the proof simple.
 *   - For k = V it degenerates to the ordinary MST.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

class UnionFind {
    private parent = new Map<string, string>();

    find(x: string): string {
        if (this.parent.get(x) === undefined) {
            this.parent.set(x, x);
        }
        const root = this.parent.get(x) as string;
        if (root !== x) {
            this.parent.set(x, this.find(root));
        }
        return this.parent.get(x) as string;
    }

    union(a: string, b: string): boolean {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra === rb) {
            return false;
        }
        this.parent.set(ra, rb);
        return true;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            k?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F", "G"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
        ["E", "G", 7],
        ["F", "G", 1],
    ];
    const k = Math.min(Math.max(task.k ?? 4, 1), vertices.length);

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    let bestWeight = Infinity;
    let bestSubset: string[] = [];
    let subsetsTried = 0;
    let connectedSubsets = 0;

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta,
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `k-MST with k = ${k}: enumerate all ${vertices.length}-choose-${k} vertex subsets and keep the lightest connected one.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { k, subsets: 0, bestWeight: Infinity },
    };
    step += 1;

    // Every k-subset of vertex indices, in lexicographic order.
    const subset: number[] = Array.from({ length: k }, (_, i) => i);
    const subsets: number[][] = [];
    for (;;) {
        subsets.push([...subset]);
        let i = k - 1;
        while (i >= 0 && subset[i] === vertices.length - k + i) i -= 1;
        if (i < 0) break;
        subset[i] += 1;
        for (let j = i + 1; j < k; j += 1) subset[j] = subset[j - 1]! + 1;
    }

    for (const indices of subsets) {
        subsetsTried += 1;
        const chosen = new Set(indices.map((i) => vertices[i] as string));
        for (const node of nodes) {
            node.state = chosen.has(node.label) ? "comparing" : "unvisited";
        }
        for (const edge of edges) edge.state = "idle";

        yield snap(
            `Subset ${subsetsTried}: {${[...chosen].join(", ")}} – checking whether it can be spanned.`,
            0,
            { k, subsets: subsetsTried, bestWeight },
        );
        step += 1;

        const induced = edgeList
            .map(([a, b, weight], index) => ({ a, b, weight, index }))
            .filter(({ a, b }) => chosen.has(a) && chosen.has(b))
            .sort((x, y) => x.weight - y.weight);

        for (const item of induced) {
            const edge = edges[item.index];
            if (edge) edge.state = "comparing";
        }
        yield snap(
            `Induced subgraph has ${induced.length} edges: {${induced.map((e) => `${e.a}-${e.b}`).join(", ")}}.`,
            1,
            { k, subsets: subsetsTried, bestWeight },
        );
        step += 1;

        const uf = new UnionFind();
        const accepted: number[] = [];
        let weight = 0;
        for (const item of induced) {
            const edge = edges[item.index];
            if (edge) edge.state = "comparing";
            const merged = uf.union(item.a, item.b);
            if (merged) {
                accepted.push(item.index);
                weight += item.weight;
                if (edge) edge.state = "sorted";
            } else if (edge) {
                edge.state = "swapped";
            }
            yield snap(
                `Kruskal: ${merged ? "accept" : "reject"} ${item.a}-${item.b} (${item.weight})${merged ? `, tree weight ${weight}` : ", it closes a cycle"}.`,
                2,
                { k, subsets: subsetsTried, bestWeight },
            );
            step += 1;
        }

        if (accepted.length === k - 1) {
            connectedSubsets += 1;
            yield snap(
                `Subset is connected – spanning tree weight ${weight}.`,
                3,
                { k, subsets: subsetsTried, bestWeight, weight },
            );
            step += 1;
            if (weight < bestWeight) {
                bestWeight = weight;
                bestSubset = [...chosen];
                for (const edge of edges) {
                    if (edge.state === "sorted") edge.state = "path";
                }
                yield snap(
                    `New best: weight ${bestWeight} on {${bestSubset.join(", ")}}.`,
                    4,
                    { k, subsets: subsetsTried, bestWeight },
                );
                step += 1;
            }
        }
    }

    for (const node of nodes) {
        node.state = bestSubset.includes(node.label) ? "path" : "unvisited";
    }
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: best ${k}-vertex tree has weight ${bestWeight} on {${bestSubset.join(", ")}} (${connectedSubsets}/${subsetsTried} subsets connected).`,
        codeLineNumber: 5,
        layout: "graph",
        meta: {
            k,
            subsets: subsetsTried,
            connected: connectedSubsets,
            bestWeight,
            bestSubset: bestSubset.join(","),
        },
    };
}

const module: AlgorithmModule = {
    id: "k-minimum-spanning-tree",
    name: "k-Minimum Spanning Tree",
    category: "mst",
    complexity: { time: "O(C(V,k) · E log E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F", "G"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
            ["E", "G", 7],
            ["F", "G", 1],
        ],
        k: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "for every vertex subset S with |S| = k:",
        "collect the edges whose endpoints both lie in S",
        "run Kruskal on that induced subgraph",
        "if all k vertices become connected, note the tree weight",
        "keep the subset with the smallest spanning-tree weight",
        "done: report the best k-vertex tree",
    ],
    education: {
        intuition:
            "A k-MST is a connected set of exactly k vertices with the cheapest edges. Trying every k-vertex subset and solving an ordinary MST inside it is the simplest exact strategy, and it makes the exponential cost visible.",
        invariants: [
            "The accepted edges inside a subset form a forest with no cycle.",
            "A subset contributes only when Kruskal connects all of its k vertices.",
            "bestWeight is the minimum over every fully processed subset.",
        ],
        correctness:
            "Every feasible k-vertex tree uses some k-vertex subset S, and its weight is at least the MST weight of the induced subgraph on S. Enumerating all subsets therefore examines a candidate no heavier than any feasible tree, and the recorded minimum is attained by an actual spanning tree of its subset, so it is optimal.",
        complexityRationale:
            "There are C(V,k) subsets; each runs Kruskal in O(E log E) after filtering edges. Union-find and the edge list use O(V+E) space. The exponential factor in k is the price of exactness for an NP-hard problem.",
        uses: [
            "Facility location with a fixed budget of sites",
            "Prize-collecting clustering on small instances",
            "A baseline for judging k-MST heuristics",
        ],
        references: [
            "Ravi, Sundaram, Marathe, Rosenkrantz, and Ravi, Spanning Trees Short or Small, SODA 1994",
            "Garey and Johnson, Computers and Intractability, problem ND12",
        ],
        workedExample:
            "On four vertices with edges AB=1, BC=1, CD=1 and k=3, the subset {A,B,C} has MST weight 2 while {B,C,D} also has weight 2; the algorithm reports 2.",
    },
};

export default module;
