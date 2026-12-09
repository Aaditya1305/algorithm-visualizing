/**
 * rainbow-spanning-tree.ts – Rainbow Spanning Tree (matroid intersection)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A rainbow spanning tree is a spanning tree whose edges all have different
 * colors. Finding one is a matroid intersection problem: the edge set must be
 * independent in the graphic matroid (a forest) and in the partition matroid
 * that allows at most one edge per color. The unweighted matroid intersection
 * algorithm grows a common independent set I by searching an exchange graph
 * for an alternating path and flipping membership along it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r · E²) for r augmentations by E elements (small graphs)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges in the current set I are GREEN (sorted).
 *   - The alternating exchange path is YELLOW then CYAN (path).
 *   - Edge labels are their colors.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - I is always both a forest and color-distinct.
 *   - At termination I is a maximum common independent set.
 *   - A set of size V − 1 is exactly a rainbow spanning tree.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "../graph/graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { vertices?: string[]; edges?: Array<[string, string, string]> } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, string]> = task.edges ?? [
        ["A", "B", "red"],
        ["B", "C", "blue"],
        ["C", "D", "green"],
        ["D", "E", "yellow"],
        ["A", "C", "blue"],
        ["B", "D", "green"],
        ["A", "E", "red"],
        ["C", "E", "purple"],
    ];
    const vertexIndex = new Map(vertices.map((vertex, index) => [vertex, index]));

    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, color], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: color,
        state: "idle",
        directed: false,
    }));
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));

    const chosen = new Set<number>();
    let step = 0;
    let rounds = 0;
    let pathEdgeList: number[] = [];

    const isForest = (selection: number[]): boolean => {
        const parent = vertices.map((_, index) => index);
        const find = (value: number): number => {
            let root = value;
            while (parent[root] !== root) {
                root = parent[root] as number;
            }
            while (parent[value] !== root) {
                const next = parent[value] as number;
                parent[value] = root;
                value = next;
            }
            return root;
        };
        for (const index of selection) {
            const edge = edgeList[index];
            if (!edge) {
                continue;
            }
            const a = vertexIndex.get(edge[0]) ?? 0;
            const b = vertexIndex.get(edge[1]) ?? 0;
            const ra = find(a);
            const rb = find(b);
            if (ra === rb) {
                return false;
            }
            parent[ra] = rb;
        }
        return true;
    };

    const colorCounts = (): Map<string, number> => {
        const counts = new Map<string, number>();
        for (const index of chosen) {
            const color = edgeList[index]?.[2] ?? "";
            counts.set(color, (counts.get(color) ?? 0) + 1);
        }
        return counts;
    };

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const index of chosen) {
            const edge = edgeById.get(`edge-${index}`);
            if (edge) {
                edge.state = "sorted";
            }
        }
        for (const index of pathEdgeList) {
            const edge = edgeById.get(`edge-${index}`);
            if (edge) {
                edge.state = chosen.has(index) ? "path" : "comparing";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                chosen: chosen.size,
                rounds,
                rainbow: chosen.size === vertices.length - 1 && isForest([...chosen]),
                colors: [...chosen].map((index) => edgeList[index]?.[2] ?? ""),
                chosenEdges: [...chosen],
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield render(`Rainbow spanning tree on ${vertices.length} vertices and ${edgeList.length} colored edges.`, 0);

    let guard = 0;
    let shownForestArc = false;
    let shownColorArc = false;
    while (guard < edgeList.length + 2) {
        guard += 1;
        rounds += 1;
        const counts = colorCounts();

        const outside: number[] = [];
        for (let index = 0; index < edgeList.length; index += 1) {
            if (!chosen.has(index)) {
                outside.push(index);
            }
        }
        const canAddForest = outside.filter((index) => isForest([...chosen, index]));
        const canAddColor = outside.filter((index) => (counts.get(edgeList[index]?.[2] ?? "") ?? 0) === 0);

        yield render(
            `Round ${rounds}: I is a forest with distinct colors – ${canAddForest.length} edge(s) can extend the forest, ${canAddColor.length} can extend the colors.`,
            1,
        );
        yield render(
            `Addable sets: forest-first ${canAddForest.join(",") || "none"}; color-free ${canAddColor.join(",") || "none"}.`,
            2,
        );

        // Exchange graph search.
        const predecessor = new Map<number, number>();
        const queue: number[] = [];
        for (const index of canAddForest) {
            if (!predecessor.has(index)) {
                predecessor.set(index, -1);
                queue.push(index);
            }
        }
        let target = -1;
        const targetSet = new Set(canAddColor);
        while (queue.length > 0) {
            const current = queue.shift();
            if (current === undefined) {
                continue;
            }
            if (targetSet.has(current)) {
                target = current;
                break;
            }
            if (chosen.has(current)) {
                // Inside → outside when the swap keeps I a forest.
                for (const index of outside) {
                    if (predecessor.has(index)) {
                        continue;
                    }
                    const selection = [...chosen].filter((value) => value !== current);
                    selection.push(index);
                    if (isForest(selection)) {
                        predecessor.set(index, current);
                        queue.push(index);
                    }
                }
            } else {
                // Outside → inside when the swap keeps the colors distinct.
                for (const index of chosen) {
                    if (predecessor.has(index)) {
                        continue;
                    }
                    const color = edgeList[current]?.[2] ?? "";
                    const count = counts.get(color) ?? 0;
                    const allowed =
                        count === 0 || (count === 1 && (edgeList[index]?.[2] ?? "") === color);
                    if (allowed) {
                        predecessor.set(index, current);
                        queue.push(index);
                    }
                }
            }
        }

        if (target < 0) {
            yield render("No exchange path remains – I is a maximum common independent set.", 7);
            break;
        }

        // Reconstruct and show the alternating path.
        const path: number[] = [];
        let cursor = target;
        while (cursor !== -1) {
            path.push(cursor);
            cursor = predecessor.get(cursor) ?? -1;
        }
        path.reverse();
        pathEdgeList = path;
        yield render(
            `Exchange path ${path.join(" → ")} from a forest-addable edge to a color-addable edge.`,
            5,
            { pathLength: path.length },
        );

        for (const index of path) {
            if (chosen.has(index)) {
                chosen.delete(index);
            } else {
                chosen.add(index);
            }
        }
        pathEdgeList = [];
        yield render(`Flipped the path – |I| is now ${chosen.size}.`, 6);

        // Show one exchange arc of each direction once, so both construction
        // lines are illustrated.
        const anchor = [...chosen][0];
        if (!shownForestArc && anchor !== undefined) {
            const y = [...Array(edgeList.length).keys()].find(
                (index) => !chosen.has(index) && isForest([...chosen, index]),
            );
            if (y !== undefined) {
                shownForestArc = true;
                yield render(`Exchange arc ${anchor} → ${y}: swapping keeps I a forest.`, 3);
            }
        }
        if (!shownColorArc && anchor !== undefined) {
            const usedColors = colorCounts();
            const y = [...Array(edgeList.length).keys()].find(
                (index) => !chosen.has(index) && (usedColors.get(edgeList[index]?.[2] ?? "") ?? 0) === 0,
            );
            if (y !== undefined) {
                shownColorArc = true;
                yield render(`Exchange arc ${y} → ${anchor}: the color of ${y} is still free.`, 4);
            }
        }

        if (chosen.size === vertices.length - 1) {
            break;
        }
        yield render("Repeat the exchange search with the larger I.", 7);
    }

    const rainbow = chosen.size === vertices.length - 1 && isForest([...chosen]);
    yield render(
        `Done: |I| = ${chosen.size}. ${rainbow ? "I is a rainbow spanning tree." : "No rainbow spanning tree exists for this graph."}`,
        8,
        { rainbow },
    );
}

/** The Rainbow Spanning Tree module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A rainbow spanning tree must satisfy two independence rules at once: it may not contain a cycle, and it may not contain two edges of the same color. Those are two matroids on the same edge set, so the problem is matroid intersection. The algorithm keeps a set that is independent in both, then looks for an alternating swap path that lets it grow by one.",
        invariants: [
            "I is a forest.",
            "I has at most one edge of each color.",
            "Every augmentation increases |I| by exactly one.",
        ],
        correctness:
            "The unweighted matroid intersection theorem says that I is maximum exactly when the exchange graph has no path from an element addable to the first matroid to an element addable to the second. Each shortest augmenting path flips one more outside element than inside, so |I| grows and the invariants are preserved by the definition of the exchange arcs. When |I| = V − 1 and I is a forest on V vertices, it is connected, hence a spanning tree, and the partition matroid makes its colors distinct.",
        complexityRationale:
            "There are at most V − 1 augmentations. Each builds an exchange graph with O(E) vertices and O(E²) candidate swaps, and each independence test is O(V), giving O(r·E²) up to the DSU factor on small graphs. Storage is the graph plus the current set, O(V + E).",
        uses: [
            "Spectrum assignment where each link needs a distinct channel",
            "Scheduling with one resource of each kind",
            "Teaching matroid intersection as a generalization of matching",
        ],
        references: [
            "J. Edmonds, Matroid Intersection and Submodular Functions, 1970",
            "E. Lawler, Combinatorial Optimization: Networks and Matroids, 1976",
        ],
        workedExample:
            "On a path A-B-C-D-E colored red, blue, green, yellow the four path edges are already a rainbow tree. Adding a blue A-C edge forces the exchange graph to reroute: the blue chord can only enter if the old blue edge leaves, so I keeps one blue edge while staying acyclic.",
    },
    id: "rainbow-spanning-tree",
    name: "Rainbow Spanning Tree",
    category: "mst",
    complexity: { time: "O(r·E²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", "red"],
            ["B", "C", "blue"],
            ["C", "D", "green"],
            ["D", "E", "yellow"],
            ["A", "C", "blue"],
            ["B", "D", "green"],
            ["A", "E", "red"],
            ["C", "E", "purple"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with an empty set I of chosen edges",
        "check that I is a forest and has distinct colors",
        "an outside edge y can enter if I + y stays independent",
        "build arc x → y when swapping x for y keeps I a forest",
        "build arc y → x when swapping keeps the colors distinct",
        "search from forest-addable edges to color-addable edges",
        "augment I along the alternating path, flipping membership",
        "repeat until no exchange path exists",
        "done: I is a maximum common independent set, a rainbow tree when |I| = V − 1",
    ],
};

export default module;
