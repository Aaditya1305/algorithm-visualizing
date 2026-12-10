/**
 * matroid-intersection.ts – Weighted-Free Matroid Intersection (Graphic × Partition)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Matroid intersection finds a largest set that is independent in two
 * matroids at once. This module uses a graphic matroid (sets of edges that
 * form a forest) and a partition matroid (at most one edge of each color), so
 * the answer is a largest rainbow forest – the shared structure behind
 * spanning trees with side constraints and matchings.
 *
 * Starting from a common independent set I, build the exchange digraph:
 *   - x → y when I − x + y is independent in the graphic matroid,
 *   - y → x when I − x + y is independent in the partition matroid.
 * A shortest path from a graphic-source to a partition-sink augments I by
 * symmetric difference. When no path exists, I is maximum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r · E²) for r augmentations with independence checks
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Elements of I are GREEN (sorted).
 *   - The augmenting exchange path is CYAN (path).
 *   - Exchange sources are YELLOW (comparing) and sinks PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The augmenting-path theorem makes the greedy-looking process exact.
 *   - Both independence oracles are simple and local.
 *   - Swapping the matroids changes the application, not the algorithm.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, string]>;
        } | null) ?? {};
    const elementList: Array<[string, string, string]> = task.edges ?? [
        ["A", "B", "red"],
        ["B", "C", "blue"],
        ["C", "D", "green"],
        ["D", "E", "yellow"],
        ["A", "C", "red"],
        ["B", "D", "blue"],
    ];

    const vertexSet = new Set<string>(task.vertices ?? []);
    for (const [u, v] of elementList) {
        vertexSet.add(u);
        vertexSet.add(v);
    }
    const vertices = [...vertexSet].sort();
    const m = elementList.length;

    // Graphic matroid: the edge set is acyclic.
    const isForest = (set: Set<number>): boolean => {
        const parent = new Map<string, string>(vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
            while ((parent.get(x) ?? x) !== root) {
                const next = parent.get(x) ?? root;
                parent.set(x, root);
                x = next;
            }
            return root;
        };
        for (const index of set) {
            const edge = elementList[index];
            if (!edge) continue;
            const [u, v] = edge;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) return false;
            parent.set(ru, rv);
        }
        return true;
    };

    // Partition matroid: at most one edge per color.
    const isColorIndependent = (set: Set<number>): boolean => {
        const colors = new Set<string>();
        for (const index of set) {
            const color = elementList[index]?.[2] ?? "";
            if (colors.has(color)) return false;
            colors.add(color);
        }
        return true;
    };

    const I = new Set<number>();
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
    const elementEdges: VisualEdge[] = elementList.map(([u, v, color], i) => ({
        id: `element-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: color,
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        states?: Map<number, EntityState>,
    ): VisualFrame => {
        for (const edge of elementEdges) {
            const index = Number(edge.id.split("-")[1]);
            edge.state = states?.get(index) ?? (I.has(index) ? "sorted" : "idle");
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: elementEdges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                size: I.size,
                elements: [...I].sort((a, b) => a - b),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    // Frame for pseudocode line 0: the ground set.
    yield snap(
        `Ground set: ${m} colored edges on ${vertices.length} vertices; start with I = ∅.`,
        0,
        { iterations: 0 },
    );

    interface BfsResult {
        path: number[];
        sources: number[];
        sinks: number[];
    }

    const bfs = (): BfsResult => {
        const sources: number[] = [];
        const sinks: number[] = [];
        for (let y = 0; y < m; y += 1) {
            if (I.has(y)) continue;
            if (isForest(new Set([...I, y]))) sources.push(y);
            if (isColorIndependent(new Set([...I, y]))) sinks.push(y);
        }
        const dist = new Map<number, number>();
        const parent = new Map<number, number>();
        const queue: number[] = [];
        for (const y of sources) {
            dist.set(y, 0);
            queue.push(y);
        }
        let end: number | null = null;
        while (queue.length > 0) {
            const node = queue.shift();
            if (node === undefined) continue;
            if (sinks.includes(node)) {
                end = node;
                break;
            }
            if (I.has(node)) {
                // Graphic exchange: I - x + y must stay acyclic.
                for (let y = 0; y < m; y += 1) {
                    if (I.has(y) || dist.has(y)) continue;
                    const trial = new Set(I);
                    trial.delete(node);
                    trial.add(y);
                    if (isForest(trial)) {
                        dist.set(y, (dist.get(node) ?? 0) + 1);
                        parent.set(y, node);
                        queue.push(y);
                    }
                }
            } else {
                // Partition exchange: I - x + y must keep colors unique.
                for (const x of I) {
                    if (dist.has(x)) continue;
                    const trial = new Set(I);
                    trial.delete(x);
                    trial.add(node);
                    if (isColorIndependent(trial)) {
                        dist.set(x, (dist.get(node) ?? 0) + 1);
                        parent.set(x, node);
                        queue.push(x);
                    }
                }
            }
        }
        const path: number[] = [];
        if (end !== null) {
            let cursor: number | undefined = end;
            while (cursor !== undefined) {
                path.push(cursor);
                cursor = parent.get(cursor);
            }
            path.reverse();
        }
        return { path, sources, sinks };
    };

    let iterations = 0;
    for (;;) {
        iterations += 1;
        const result = bfs();

        // Frame for pseudocode line 1: the exchange digraph.
        yield snap(
            `Iteration ${iterations}: exchange digraph built for |I| = ${I.size}.`,
            1,
            { iterations },
        );

        // Frame for pseudocode line 2: sources and sinks.
        yield snap(
            `Graphic sources {${result.sources.join(", ")}} and partition sinks {${result.sinks.join(", ")}}.`,
            2,
            {
                iterations,
                sources: result.sources.join(","),
                sinks: result.sinks.join(","),
            },
        );

        // Frame for pseudocode line 3: BFS result.
        const path = result.path;
        const pathStates = new Map<number, EntityState>();
        for (const index of path) pathStates.set(index, "path");
        for (const index of result.sources) {
            if (!pathStates.has(index)) pathStates.set(index, "comparing");
        }
        for (const index of result.sinks) {
            if (!pathStates.has(index)) pathStates.set(index, "pivot");
        }
        yield snap(
            path.length > 0
                ? `Shortest exchange path: ${path.map((i) => `e${i}`).join(" → ")}.`
                : "No exchange path from a source to a sink.",
            3,
            { iterations, path: path.join("→") },
            pathStates,
        );

        if (path.length === 0) {
            // Frame for pseudocode line 4: optimality certificate.
            yield snap(
                `No augmenting exchange path – I is a maximum common independent set of size ${I.size}.`,
                4,
                { iterations },
            );
            break;
        }

        // Frame for pseudocode line 5: symmetric difference.
        for (const index of path) {
            if (I.has(index)) I.delete(index);
            else I.add(index);
        }
        const augmentStates = new Map<number, EntityState>();
        for (const index of path) augmentStates.set(index, "path");
        yield snap(
            `Augment by symmetric difference – |I| grows to ${I.size}: {${[...I].sort((a, b) => a - b).join(", ")}}.`,
            5,
            { iterations },
            augmentStates,
        );

        // Frame for pseudocode line 6: loop again.
        yield snap(`Repeat the exchange search with the larger I.`, 6, { iterations });
    }

    // Frame for pseudocode line 7: the answer.
    yield snap(
        `Matroid intersection complete: maximum common independent set {${[...I].sort((a, b) => a - b).join(", ")}} of size ${I.size}.`,
        7,
        { iterations },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two matroids disagree about which sets are independent. Start with a set that satisfies both and ask whether one more element can be squeezed in. The exchange graph records which single swaps keep each matroid happy, and an alternating path from an addable element to a removable one performs a whole chain of swaps at once, growing the set by one.",
        invariants: [
            "I is independent in both matroids before and after every augmentation.",
            "Exchange arcs encode exactly the single-element swaps that preserve independence.",
            "If no source-to-sink path exists, neither does a larger common independent set.",
        ],
        correctness:
            "The augmenting-path theorem for matroid intersection states that a common independent set is maximum exactly when its exchange digraph has no path from a source to a sink. Toggling the path's elements along a shortest path preserves independence in both matroids because each consecutive pair is a legal exchange, and the set grows by one. Termination follows from the strictly increasing size, bounded by the common rank.",
        complexityRationale:
            "At most r augmentations occur for common rank r. Each BFS builds O(E) exchange arcs and each independence test costs O(E α(V)) or O(E), giving O(r E²) time. The ground set, exchange arcs, and parent maps use O(V + E) space.",
        uses: [
            "Spanning trees with degree or color constraints",
            "Bipartite matching viewed as transversal × free matroid",
            "Scheduling with two independent feasibility systems",
        ],
        references: [
            "J. Edmonds, \"Matroid Partition\", 1968",
            "L. Lovász and M. Plummer, Matching Theory, Chapter on matroid intersection",
            "A. Schrijver, Combinatorial Optimization, Part IV",
        ],
        workedExample:
            "Edges A-B red, B-C blue, C-D green, D-E yellow, A-C red, B-D blue. The first four edges are a rainbow forest of size 4. Adding A-C repeats red, and adding B-D repeats blue, and no exchange path frees a color, so the maximum is 4.",
    },
    id: "matroid-intersection",
    name: "Matroid Intersection",
    category: "mst",
    complexity: { time: "O(r·E²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", "red"],
            ["B", "C", "blue"],
            ["C", "D", "green"],
            ["D", "E", "yellow"],
            ["A", "C", "red"],
            ["B", "D", "blue"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with a common independent set I ← ∅",
        "build the exchange digraph from graphic and partition exchanges",
        "mark graphic sources and partition sinks among elements outside I",
        "breadth-first search for a shortest source-to-sink path",
        "if no path exists: I is maximum, stop",
        "augment I by symmetric difference with the path",
        "repeat from the exchange digraph with the larger I",
        "done: report the maximum common independent set",
    ],
};

export default module;
