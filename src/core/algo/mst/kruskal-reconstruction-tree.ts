/**
 * kruskal-reconstruction-tree.ts - Kruskal Reconstruction Tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Running Kruskal's algorithm and recording every union as a new internal node
 * builds a binary tree whose leaves are the original vertices. An internal
 * node is labeled with the weight of the edge that merged its two children.
 * The label of the lowest common ancestor of u and v is then exactly the
 * minimax (bottleneck) distance between them: the smallest possible maximum
 * edge weight on any u-v path. The structure answers many such queries after
 * one O(E log E) build.
 *
 * This is not Kruskal's MST algorithm again: the MST is a byproduct, and the
 * deliverable here is the query structure and its bottleneck answers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) to build, O(log n) per query after depths are known
 *   Space: O(V) nodes (2V - 1 in a connected graph)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Leaves are original vertices; internal nodes show the merge weight.
 *   - The node just created flashes COMPARING; its children are VISITED.
 *   - Query paths are CYAN (path) with the LCA as the answer node.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A connected graph yields exactly 2V - 1 nodes and 2V - 2 edges.
 *   - LCA weight equals the minimax distance for every pair.
 *   - Skipped edges lie inside one component and cannot lower any bottleneck.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface KNode {
    id: number;
    label: string;
    weight: number;
    children: number[];
    parent: number | null;
}

interface KrtInput {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    queries?: Array<[string, string]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KrtInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 2],
        ["A", "C", 3],
        ["C", "D", 4],
        ["D", "E", 5],
        ["E", "F", 6],
        ["D", "F", 7],
    ];
    const queries: Array<[string, string]> = task.queries ?? [
        ["A", "F"],
        ["B", "D"],
        ["C", "E"],
        ["A", "C"],
        ["D", "F"],
    ];

    const vertexIndex = new Map(vertices.map((vertex, index) => [vertex, index]));
    const dsu = vertices.map((_, index) => index);
    const find = (x: number): number => {
        let root = x;
        while (dsu[root] !== root) root = dsu[root] as number;
        let current = x;
        while (dsu[current] !== root) {
            const next = dsu[current] as number;
            dsu[current] = root;
            current = next;
        }
        return root;
    };

    const nodes: KNode[] = vertices.map((vertex, index) => ({
        id: index,
        label: vertex,
        weight: Number.NEGATIVE_INFINITY,
        children: [],
        parent: null,
    }));
    const componentNode = new Map<number, number>(vertices.map((_, index) => [index, index]));

    const depthOf = (id: number): number => {
        let depth = 0;
        let current = nodes[id] as KNode;
        while (current.parent !== null) {
            current = nodes[current.parent] as KNode;
            depth += 1;
        }
        return depth;
    };
    const rootOf = (id: number): number => {
        let current = id;
        while ((nodes[current] as KNode).parent !== null)
            current = (nodes[current] as KNode).parent as number;
        return current;
    };
    const lca = (a: number, b: number): number | null => {
        if (rootOf(a) !== rootOf(b)) return null;
        let x = a;
        let y = b;
        let dx = depthOf(x);
        let dy = depthOf(y);
        while (dx > dy) {
            x = (nodes[x] as KNode).parent as number;
            dx -= 1;
        }
        while (dy > dx) {
            y = (nodes[y] as KNode).parent as number;
            dy -= 1;
        }
        while (x !== y) {
            x = (nodes[x] as KNode).parent as number;
            y = (nodes[y] as KNode).parent as number;
        }
        return x;
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<number>,
        pathNodes: Set<number> = new Set(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = nodes.map((node) => ({
            id: `krt-${node.id}`,
            type: "node" as const,
            label: node.label,
            value: node.weight,
            state: (pathNodes.has(node.id)
                ? "path"
                : highlight.has(node.id)
                  ? "comparing"
                  : node.children.length > 0
                    ? "visited"
                    : "unvisited") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { weight: node.weight, leaves: node.children.length === 0 },
        }));
        const edges: VisualEdge[] = [];
        for (const node of nodes) {
            if (node.parent === null) continue;
            edges.push({
                id: `krt-edge-${node.parent}-${node.id}`,
                sourceId: `krt-${node.parent}`,
                targetId: `krt-${node.id}`,
                label: "",
                state: pathNodes.has(node.id) && pathNodes.has(node.parent) ? "path" : "idle",
                directed: true,
            });
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Start with ${vertices.length} leaf nodes, one per vertex; no merges yet.`,
        0,
        new Set(),
    );

    const sorted = edgeList
        .map((edge, index) => ({ edge, index }))
        .sort((a, b) => (a.edge[2] as number) - (b.edge[2] as number) || a.index - b.index);

    let merges = 0;
    for (const { edge } of sorted) {
        const [a, b, weight] = edge;
        const ia = vertexIndex.get(a);
        const ib = vertexIndex.get(b);
        if (ia === undefined || ib === undefined) continue;
        yield snap(`Consider edge ${a}-${b} with weight ${weight}.`, 1, new Set(), new Set(), {
            edge: `${a}-${b}`,
            weight,
            components: vertices.length - merges,
        });
        const ra = find(ia);
        const rb = find(ib);
        if (ra !== rb) {
            yield snap(
                `${a} and ${b} are in different components, so Kruskal merges them.`,
                2,
                new Set(),
                new Set(),
                { edge: `${a}-${b}`, weight },
            );
            const ca = componentNode.get(ra) as number;
            const cb = componentNode.get(rb) as number;
            const id = nodes.length;
            const node: KNode = {
                id,
                label: String(weight),
                weight,
                children: [ca, cb],
                parent: null,
            };
            nodes.push(node);
            (nodes[ca] as KNode).parent = id;
            (nodes[cb] as KNode).parent = id;
            dsu[rb] = ra;
            componentNode.delete(rb);
            componentNode.set(ra, id);
            merges += 1;
            yield snap(
                `Create internal node ${weight} with children ${(nodes[ca] as KNode).label} and ${(nodes[cb] as KNode).label}.`,
                3,
                new Set([id]),
                new Set([ca, cb]),
                { edge: `${a}-${b}`, weight, nodes: nodes.length },
            );
        } else {
            yield snap(
                `${a} and ${b} are already connected, so this edge is skipped; it cannot improve any bottleneck.`,
                4,
                new Set(),
                new Set(),
                { edge: `${a}-${b}`, weight },
            );
        }
    }

    for (const [u, v] of queries) {
        const iu = vertexIndex.get(u);
        const iv = vertexIndex.get(v);
        if (iu === undefined || iv === undefined) continue;
        const ancestor = lca(iu, iv);
        const pathNodes = new Set<number>();
        if (ancestor !== null) {
            let x: number | null = iu;
            while (x !== null) {
                pathNodes.add(x);
                if (x === ancestor) break;
                x = (nodes[x] as KNode).parent;
            }
            let y: number | null = iv;
            while (y !== null) {
                pathNodes.add(y);
                if (y === ancestor) break;
                y = (nodes[y] as KNode).parent;
            }
        }
        const bottleneck = ancestor === null ? -1 : (nodes[ancestor] as KNode).weight;
        yield snap(
            ancestor === null
                ? `Query ${u}-${v}: vertices lie in different components, so no path exists.`
                : `Query ${u}-${v}: LCA is node ${bottleneck}, so the minimax distance is ${bottleneck}.`,
            5,
            new Set(ancestor === null ? [] : [ancestor]),
            pathNodes,
            { query: `${u}-${v}`, bottleneck },
        );
    }

    yield snap(
        `Done: ${nodes.length} nodes (${vertices.length} leaves, ${merges} merges) answer bottleneck queries by LCA.`,
        6,
        new Set(),
        new Set(),
        { nodes: nodes.length, merges, connected: merges === vertices.length - 1 },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Kruskal's algorithm merges components from cheap to expensive edges. If each merge becomes an internal tree node labeled with the edge weight, the moment two vertices first become connected is their lowest common ancestor, and its label is the smallest maximum edge on any path between them. The tree turns a repeated path problem into a single LCA lookup.",
        invariants: [
            "Leaves are the original vertices and internal nodes are union events.",
            "Labels along any root-to-leaf path are non-decreasing.",
            "The LCA label of u and v is the weight of the edge that first connected them.",
        ],
        correctness:
            "Before the merge at weight w, u and v are in different components and every path between them uses an edge of weight at least w, because Kruskal has already accepted every cheaper edge. The merge at w connects them, so a path with maximum edge w exists. Hence the first connection weight is the minimax distance, and it is exactly the LCA label in the reconstruction tree.",
        complexityRationale:
            "Sorting E edges costs O(E log E), and DSU operations are near constant. The tree has 2V - 1 nodes, and LCA after depth computation costs O(log n) with parent walks, or O(1) with binary lifting. Space is O(V) for the tree.",
        uses: [
            "Widest-path and bottleneck capacity queries in networks",
            "Offline minimax queries on undirected graphs",
            "Building a tree that encodes the connected-component merge order",
        ],
        references: [
            "Kruskal, On the Shortest Spanning Subtree of a Graph, 1956",
            "Demaine, Landau, and Weimann, Kruskal Reconstruction Trees, 2014",
        ],
        workedExample:
            "For a triangle A-B 1, B-C 2, A-C 3, Kruskal merges A and B into node 1, then that component with C into node 2. The LCA of A and C is node 2, so the minimax distance A-C is 2, realized by A-B-C even though the direct edge costs 3.",
    },
    id: "kruskal-reconstruction-tree",
    name: "Kruskal Reconstruction Tree",
    category: "mst",
    complexity: { time: "O(E log E) build, O(log n) query", space: "O(V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 2],
            ["A", "C", 3],
            ["C", "D", 4],
            ["D", "E", 5],
            ["E", "F", 6],
            ["D", "F", 7],
        ],
        queries: [
            ["A", "F"],
            ["B", "D"],
            ["C", "E"],
            ["A", "C"],
            ["D", "F"],
        ],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "sort edges by weight; each vertex starts as a leaf in its own component",
        "for each edge u-v in increasing weight:",
        "  if u and v are in different components: merge them",
        "  create an internal node labeled with the weight, children = the two roots",
        "  else skip the edge, since it would close a cycle",
        "query(u, v): the label of the lowest common ancestor is the minimax distance",
        "done: the reconstruction tree answers bottleneck queries after one build",
    ],
};

export default module;
