/**
 * hypergraph-spanning-tree.ts – Maximum-Weight Hyperforest (Hypergraphic Matroid Greedy)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hyperedge is an arbitrary set of vertices, and a collection of hyperedges
 * is a hyperforest when every nonempty subcollection F' has strictly more
 * vertices in its union than hyperedges: |∪F'| ≥ |F'| + 1. That family is a
 * matroid – the hypergraphic matroid – so sorting hyperedges by weight and
 * accepting one whenever independence survives yields a maximum-weight
 * hyperforest. On a connected hypergraph with rank n − 1 the result is a
 * maximum-weight spanning hypertree.
 *
 * For a graph (all hyperedges of size two) the condition is exactly
 * acyclicity, so this is Kruskal's algorithm generalized to hyperedges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(H · 2^H · V) – the independence oracle enumerates subcollections
 *   Space: O(V + H) for the incidence representation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices and hyperedges are both nodes, joined by incidence edges.
 *   - The hyperedge under test is YELLOW (comparing).
 *   - Accepted hyperedges are GREEN (sorted); rejected ones are RED (error).
 *   - Spanning-tree incidence edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Greedy is exact because hyperforests are the independent sets of a matroid.
 *   - The rank condition is checkable on small instances by enumeration.
 *   - A 2-uniform hypergraph reproduces ordinary Kruskal.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Hyperedge {
    id: string;
    vertices: string[];
    weight: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            hyperedges?: Array<{ id?: string; vertices: string[]; weight: number }>;
        } | null) ?? {};
    const raw = task.hyperedges ?? [
        { vertices: ["A", "B"], weight: 5 },
        { vertices: ["B", "C", "D"], weight: 4 },
        { vertices: ["A", "C", "D"], weight: 3 },
        { vertices: ["D", "E"], weight: 2 },
        { vertices: ["C", "E"], weight: 1 },
    ];
    const hyperedges: Hyperedge[] = raw.map((edge, i) => ({
        id: edge.id ?? `H${i + 1}`,
        vertices: edge.vertices,
        weight: edge.weight,
    }));
    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const edge of hyperedges) {
        for (const v of edge.vertices) vertexSet.add(v);
    }
    const vertices = [...vertexSet].sort();

    const order = hyperedges
        .map((edge, index) => ({ edge, index }))
        .sort((a, b) => b.edge.weight - a.edge.weight || a.edge.id.localeCompare(b.edge.id))
        .map(({ index }) => index);

    const isIndependent = (
        set: number[],
    ): { ok: boolean; violation?: number[] } => {
        // shortcut: exponential independence oracle, upgrade to a
        // matroid-partition rank oracle for large hypergraphs.
        const limit = 1 << set.length;
        for (let mask = 1; mask < limit; mask += 1) {
            const union = new Set<string>();
            const subset: number[] = [];
            for (let j = 0; j < set.length; j += 1) {
                if ((mask & (1 << j)) === 0) continue;
                const index = set[j];
                if (index === undefined) continue;
                subset.push(index);
                for (const v of hyperedges[index]?.vertices ?? []) union.add(v);
            }
            if (union.size < subset.length + 1) {
                return { ok: false, violation: subset };
            }
        }
        return { ok: true };
    };

    const vertexNodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { kind: "vertex" },
    }));
    const hyperNodes: VisualEntity[] = hyperedges.map((edge, i) => ({
        id: `hyper-${i}`,
        type: "node",
        label: `${edge.id} (${edge.weight})`,
        value: edge.id,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { kind: "hyperedge" },
    }));
    const incidence: Array<{ edge: VisualEdge; hyper: number }> = [];
    hyperedges.forEach((edge, i) => {
        edge.vertices.forEach((v, j) => {
            incidence.push({
                hyper: i,
                edge: {
                    id: `inc-${i}-${v}-${j}`,
                    sourceId: `hyper-${i}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "idle",
                    directed: false,
                },
            });
        });
    });

    const accepted = new Set<number>();
    const rejected = new Set<number>();
    let current: number | null = null;
    let witness: number[] = [];

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
        final = false,
    ): VisualFrame => {
        for (let i = 0; i < hyperNodes.length; i += 1) {
            const node = hyperNodes[i];
            if (!node) continue;
            node.state =
                i === current
                    ? "comparing"
                    : accepted.has(i)
                      ? "sorted"
                      : rejected.has(i)
                        ? "error"
                        : "unvisited";
        }
        for (const item of incidence) {
            item.edge.state = accepted.has(item.hyper)
                ? "path"
                : item.hyper === current
                  ? "active"
                  : "idle";
        }
        const spanned = new Set<string>();
        for (const i of accepted) {
            for (const v of hyperedges[i]?.vertices ?? []) spanned.add(v);
        }
        for (const node of vertexNodes) {
            const label = String(node.value);
            node.state = final && spanned.has(label) ? "sorted" : spanned.has(label) ? "visited" : "unvisited";
        }

        const totalWeight = [...accepted].reduce(
            (sum, i) => sum + (hyperedges[i]?.weight ?? 0),
            0,
        );
        const frame: VisualFrame = {
            stepNumber: step,
            entities: [...vertexNodes.map((n) => ({ ...n })), ...hyperNodes.map((n) => ({ ...n }))],
            edges: incidence.map((item) => ({ ...item.edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                accepted: accepted.size,
                rejected: rejected.size,
                weight: totalWeight,
                hyperedges: hyperedges.length,
                elements: [...accepted].sort((a, b) => a - b),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    // Frame for pseudocode line 0: the sorted order.
    yield snap(
        `Sort hyperedges by weight: ${order
            .map((i) => `${hyperedges[i]?.id}(${hyperedges[i]?.weight})`)
            .join(", ")}.`,
        0,
        { rank: 0 },
    );

    // Frame for pseudocode line 1: the empty hyperforest.
    yield snap(`Start with an empty hyperforest F.`, 1, { rank: 0 });

    for (const index of order) {
        current = index;
        const edge = hyperedges[index];
        // Frame for pseudocode line 2: consider the next hyperedge.
        yield snap(
            `Consider ${edge?.id} = {${edge?.vertices.join(", ")}} with weight ${edge?.weight}.`,
            2,
            { rank: accepted.size },
        );

        const check = isIndependent([...accepted, index]);
        witness = check.violation ?? [];
        // Frame for pseudocode line 3: the rank condition.
        yield snap(
            check.ok
                ? `Every subcollection of F ∪ {${edge?.id}} has enough vertices – independent.`
                : `Subcollection {${witness.map((i) => hyperedges[i]?.id).join(", ")}} has ${witness.length} hyperedges but only ${
                      new Set(witness.flatMap((i) => hyperedges[i]?.vertices ?? [])).size
                  } vertices.`,
            3,
            { rank: accepted.size, violation: witness.length },
        );

        if (check.ok) {
            accepted.add(index);
            // Frame for pseudocode line 4: accept.
            yield snap(
                `Accept ${edge?.id}; F now has ${accepted.size} hyperedges and total weight ${[...accepted].reduce(
                    (sum, i) => sum + (hyperedges[i]?.weight ?? 0),
                    0,
                )}.`,
                4,
                { rank: accepted.size },
            );
        } else {
            rejected.add(index);
            // Frame for pseudocode line 5: reject.
            yield snap(
                `Reject ${edge?.id}; it closes a hypercycle in F ∪ {${edge?.id}}.`,
                5,
                { rank: accepted.size, violation: witness.length },
            );
        }
        current = null;
    }

    // Frame for pseudocode line 6: all hyperedges processed.
    yield snap(
        `All ${hyperedges.length} hyperedges processed; F has ${accepted.size} and rank ${accepted.size}.`,
        6,
        { rank: accepted.size },
    );

    // Frame for pseudocode line 7: the answer.
    const totalWeight = [...accepted].reduce((sum, i) => sum + (hyperedges[i]?.weight ?? 0), 0);
    yield snap(
        `Maximum-weight hyperforest: {${[...accepted]
            .map((i) => hyperedges[i]?.id)
            .join(", ")}} with total weight ${totalWeight}.`,
        7,
        { rank: accepted.size },
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a graph, a forest is a set of edges with no cycle. For hyperedges the right generalization is that no subcollection has as many hyperedges as vertices – each hyperedge must bring a new vertex to the union. These hyperforests form a matroid, so the greedy rule that works for Kruskal also works here: take the heaviest hyperedge that keeps the family a hyperforest.",
        invariants: [
            "F is a hyperforest after every accepted edge.",
            "Every rejected hyperedge would create a subcollection with too few vertices.",
            "Greedy order is nonincreasing in weight.",
        ],
        correctness:
            "Hyperforests are exactly the independent sets of the hypergraphic matroid, whose rank condition is |∪F'| ≥ |F'| + 1 for every nonempty subcollection. The greedy algorithm on a matroid returns a maximum-weight basis by the standard exchange argument: the first edge where it differs from an optimal basis can be swapped in without losing weight. Hence the accepted set has maximum total weight among hyperforests, and it is a spanning hypertree when its size reaches the rank.",
        complexityRationale:
            "Each of H insertions runs an independence test over at most 2^H subcollections, each taking O(V) to union vertices, so the worst case is O(H 2^H V). The incidence representation stores one node per vertex and hyperedge plus one edge per incidence, O(V + H) space.",
        uses: [
            "Clustering where a group may share any set of features",
            "Network design with shared media (buses, switches)",
            "Teaching the matroid behind Kruskal's algorithm",
        ],
        references: [
            "J. Kruskal, \"On the Shortest Spanning Subtree of a Graph\", 1956",
            "L. Lovász, Combinatorial Problems and Exercises, hypergraphic matroid",
            "A. Frank, T. Király, and M. Kriesell, \"On decomposing a hypergraph into k connected sub-hypergraphs\", 2003",
        ],
        workedExample:
            "Hyperedges H1={A,B} 5, H2={B,C,D} 4, H3={A,C,D} 3, H4={D,E} 2, H5={C,E} 1. Greedy accepts H1, H2, H3, H4, but H5 makes the whole family have 5 edges on 5 vertices, violating the rank condition, so the answer is weight 14.",
    },
    id: "hypergraph-spanning-tree",
    name: "Hypergraph Spanning Tree",
    category: "mst",
    complexity: { time: "O(H·2^H·V)", space: "O(V + H)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        hyperedges: [
            { id: "H1", vertices: ["A", "B"], weight: 5 },
            { id: "H2", vertices: ["B", "C", "D"], weight: 4 },
            { id: "H3", vertices: ["A", "C", "D"], weight: 3 },
            { id: "H4", vertices: ["D", "E"], weight: 2 },
            { id: "H5", vertices: ["C", "E"], weight: 1 },
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the hyperedges by weight in decreasing order",
        "start with an empty hyperforest F",
        "for each hyperedge e in the sorted order",
        "  test every subcollection of F ∪ {e} for the rank condition",
        "  if each has more vertices than hyperedges: accept e into F",
        "  otherwise reject e because it closes a hypercycle",
        "continue until every hyperedge has been considered",
        "done: F is a maximum-weight hyperforest",
    ],
};

export default module;
