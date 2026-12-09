/**
 * tree-wiener-index.ts – Wiener Index of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Wiener index W(T) is the sum of the shortest-path distances over every
 * unordered pair of vertices. It is a classic measure of how compact a tree
 * is and appears in chemistry as a topological index of molecular graphs.
 *
 * The key observation is that each edge carries exactly the pairs it
 * separates: removing edge (p, c) splits the tree into a subtree of size s and
 * the remaining n - s vertices, so that edge contributes s · (n - s) to W.
 * Summing this over all edges visits every pair exactly once, along the unique
 * path between the two vertices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one traversal to root the tree, one for subtree sizes
 *   Space: O(n) for the adjacency, parent, and size tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex whose subtree is being sized is YELLOW (comparing).
 *   - Sized subtrees are GREEN (sorted).
 *   - The edge under accounting is BLUE (active).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A path on n vertices has W = n(n² - 1)/6.
 *   - A star with k leaves has W = k².
 *   - W is additive over the edges once subtree sizes are known.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield snap("Empty tree – the Wiener index is 0.", 0, { wiener: 0 });
        return;
    }

    const root = ids[0] as string;
    const parent = new Map<string, string | null>([[root, null]]);
    const order: string[] = [];
    const queue: string[] = [root];
    for (let i = 0; i < queue.length; i += 1) {
        const current = queue[i] as string;
        order.push(current);
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!parent.has(neighbor)) {
                parent.set(neighbor, current);
                queue.push(neighbor);
            }
        }
    }

    yield snap(`Root the tree at ${root} and prepare a post-order walk.`, 0, {
        n: ids.length,
        root,
    });

    const size = new Map<string, number>();
    for (let i = order.length - 1; i >= 0; i -= 1) {
        const vertex = order[i] as string;
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        let subtree = 1;
        for (const child of adjacency.get(vertex) ?? []) {
            if (parent.get(child) === vertex) {
                subtree += size.get(child) ?? 0;
            }
        }
        size.set(vertex, subtree);
        if (node) {
            node.state = "sorted";
        }
        yield snap(`Subtree of ${vertex} has ${subtree} vertex(es).`, 1, {
            vertex,
            size: subtree,
        });
    }

    let wiener = 0;
    for (const vertex of order) {
        const parentVertex = parent.get(vertex) ?? null;
        if (parentVertex === null) {
            continue;
        }
        const subtree = size.get(vertex) ?? 0;
        const contribution = subtree * (ids.length - subtree);
        for (const edge of edges) {
            const touches =
                (edge.sourceId === `node-${parentVertex}` && edge.targetId === `node-${vertex}`) ||
                (edge.sourceId === `node-${vertex}` && edge.targetId === `node-${parentVertex}`);
            if (touches) {
                edge.state = "active";
            }
        }
        yield snap(
            `Edge ${parentVertex}–${vertex} separates ${subtree} × ${ids.length - subtree} = ${contribution} pairs.`,
            2,
            { edge: `${parentVertex}-${vertex}`, contribution },
        );
        wiener += contribution;
        yield snap(`Running Wiener index is now ${wiener}.`, 3, { wiener });
    }

    const pairs = (ids.length * (ids.length - 1)) / 2;
    const average = pairs > 0 ? wiener / pairs : 0;
    yield snap(`Average distance is ${wiener} / ${pairs} = ${average.toFixed(3)}.`, 4, {
        wiener,
        average,
    });

    for (const node of nodes) {
        node.state = "sorted";
    }
    for (const edge of edges) {
        edge.state = "path";
    }
    yield snap(`Done – the Wiener index is ${wiener}.`, 5, { wiener, average });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Wiener index adds up the distance between every pair of vertices. In a tree there is exactly one path per pair, so each edge is responsible for the pairs whose path crosses it. If an edge splits the tree into pieces of size s and n - s, exactly s · (n - s) pairs cross it, and summing over edges counts every pair once.",
        invariants: [
            "Removing an edge splits a tree into exactly two components.",
            "The subtree size of a child plus the rest of the tree equals n.",
            "Every unordered pair crosses each edge on its unique path exactly once.",
        ],
        correctness:
            "Root the tree arbitrarily. For an edge from a parent to a child with subtree size s, every vertex in that subtree is paired with every vertex outside it along a path that uses the edge, giving s · (n - s) pairs. No pair uses the edge without having one endpoint on each side, and a pair's unique path crosses an edge at most once. Summing the edge contributions therefore counts each pair exactly once, which is exactly the sum of distances.",
        complexityRationale:
            "Rooting the tree visits each vertex and edge once, and the post-order pass examines each edge once more, so the total work is linear in n. The adjacency list, parent table, and subtree sizes each hold O(n) entries.",
        uses: [
            "Molecular descriptors in cheminformatics",
            "Comparing the compactness of phylogenetic trees",
            "Average-distance statistics for network topologies",
            "Baseline for tree-comparison metrics",
        ],
        references: [
            "H. Wiener, Structural determination of paraffin boiling points, J. Am. Chem. Soc. 69 (1947)",
            "D. H. Rouvray, The rich legacy of half a century of the Wiener index, 1993",
            "P. Dankelmann, Average distance and the independence number, 1992",
        ],
        workedExample:
            "On the path A-B-C-D (n = 4), the edge A-B has subtree size 1 and contributes 1 · 3 = 3, B-C contributes 2 · 2 = 4, and C-D contributes 3 · 1 = 3, for W = 10. The pairs are at distances 1, 2, 3, 1, 2, 1, which also sum to 10.",
    },
    id: "tree-wiener-index",
    name: "Tree Wiener Index",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree at any vertex and walk it once",
        "process vertices in post-order to compute subtree sizes",
        "for each edge to a child, it separates size × (n − size) pairs",
        "add that product to the Wiener index",
        "divide by the number of pairs for the average distance",
        "done: report the total distance sum",
    ],
};

export default module;
