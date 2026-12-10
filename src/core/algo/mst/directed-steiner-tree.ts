/**
 * directed-steiner-tree.ts – Directed Steiner Tree (Exact DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a directed weighted graph, a root r, and a set of terminals T, find a
 * minimum-cost arborescence rooted at r that reaches every terminal. Edges may
 * only be used in their stated direction.
 *
 * The exact algorithm for a small terminal count k is a Dreyfus-Wagner style
 * DP on terminal masks. dp[mask][v] is the cheapest arborescence rooted at v
 * that reaches the terminals in mask. It is built by merging two submask trees
 * at the same root and by propagating along *incoming* edges: if the tree is
 * rooted at v, then adding the edge u→v lets u reach the same terminals.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^k · V + 2^k · (V + E) log V) for k terminals
 *   Space: O(2^k · V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Reachable roots in the current mask are ORANGE (visited).
 *   - The root being settled is YELLOW (comparing).
 *   - The edge used for propagation is BLUE (active); the final tree is CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact for nonnegative edge costs.
 *   - Exponential in the terminal count, fine for a handful of terminals.
 *   - Unlike the undirected case, the root matters and edges are directed.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    root?: string;
    terminals?: string[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 2],
        ["A", "C", 5],
        ["B", "C", 1],
        ["B", "D", 4],
        ["C", "D", 2],
        ["D", "E", 3],
        ["C", "E", 8],
    ];
    const root = task.root ?? "A";
    const terminals = (task.terminals ?? ["D", "E"]).filter((t) => vertices.includes(t));
    const n = vertices.length;
    const k = terminals.length;
    const index = new Map(vertices.map((v, i) => [v, i]));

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
    const edges: VisualEdge[] = edgeList.map(([u, v, w], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: true,
    }));
    const incoming: Array<Array<[number, number, number]>> = Array.from({ length: n }, () => []);
    edgeList.forEach(([u, v, w], i) => {
        const a = index.get(u);
        const b = index.get(v);
        if (a === undefined || b === undefined) return;
        incoming[b]!.push([a, i, w]);
    });

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        nodeStates: Map<number, EntityState>,
        edgeStates: Map<number, EntityState>,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node, i) => ({
                ...node,
                state: nodeStates.get(i) ?? "unvisited",
            })),
            edges: edges.map((edge, i) => ({ ...edge, state: edgeStates.get(i) ?? "idle" })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    if (n === 0) {
        yield snap("Empty graph – no arborescence to build.", 0, new Map(), new Map());
        return;
    }

    const full = (1 << k) - 1;
    const dp: number[][] = Array.from({ length: 1 << k }, () => Array<number>(n).fill(Infinity));
    const split: number[][] = Array.from({ length: 1 << k }, () => Array<number>(n).fill(-1));
    const parent: number[][] = Array.from({ length: 1 << k }, () => Array<number>(n).fill(-1));

    for (let v = 0; v < n; v += 1) dp[0]![v] = 0;
    yield snap(
        "Base case: an empty terminal set costs 0 from any root.",
        0,
        new Map(vertices.map((_, i) => [i, "idle" as EntityState])),
        new Map(),
        { terminals: k },
    );

    const seedStates = new Map<number, EntityState>();
    terminals.forEach((t, i) => {
        const vi = index.get(t);
        if (vi !== undefined) {
            dp[1 << i]![vi] = 0;
            seedStates.set(vi, "sorted");
        }
    });
    yield snap(
        `Seed each terminal with its own bit at cost 0: ${terminals.map((t, i) => `${t}=bit${i}`).join(", ")}.`,
        1,
        seedStates,
        new Map(),
        { terminals: k },
    );

    for (let mask = 1; mask <= full; mask += 1) {
        const row = dp[mask] as number[];
        const maskStates = new Map<number, EntityState>();
        for (let v = 0; v < n; v += 1) if (Number.isFinite(row[v])) maskStates.set(v, "visited");
        yield snap(
            `Process terminal mask ${mask.toString(2).padStart(k, "0")}.`,
            2,
            maskStates,
            new Map(),
            { mask },
        );

        let mergeExample: { v: number; value: number; part: number } | null = null;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            const rest = mask ^ sub;
            if (rest === 0) continue;
            for (let v = 0; v < n; v += 1) {
                const candidate = (dp[sub]![v] as number) + (dp[rest]![v] as number);
                if (candidate < (row[v] as number)) {
                    row[v] = candidate;
                    split[mask]![v] = sub;
                    mergeExample = { v, value: candidate, part: sub };
                }
            }
        }
        if (mergeExample) {
            const ex = mergeExample as { v: number; value: number; part: number };
            const ms = new Map<number, EntityState>(maskStates);
            ms.set(ex.v, "comparing");
            yield snap(
                `Merge at ${vertices[ex.v]}: masks ${ex.part} and ${mask ^ ex.part} cost ${ex.value}.`,
                3,
                ms,
                new Map(),
                { mask, cost: ex.value },
            );
        }

        const inQueue = new Set<number>(
            [...Array(n).keys()].filter((v) => Number.isFinite(row[v])),
        );
        const done = new Set<number>();
        while (inQueue.size > 0) {
            let u = -1;
            for (const v of inQueue) {
                if (
                    u === -1 ||
                    (row[v] as number) < (row[u] as number) ||
                    ((row[v] as number) === (row[u] as number) && v < u)
                ) {
                    u = v;
                }
            }
            if (u === -1) break;
            inQueue.delete(u);
            done.add(u);
            const popStates = new Map<number, EntityState>(maskStates);
            for (const v of done) popStates.set(v, "visited");
            popStates.set(u, "comparing");
            yield snap(
                `Settle ${vertices[u]} at distance ${row[u]} for this mask.`,
                4,
                popStates,
                new Map(),
                { mask, vertex: vertices[u], distance: row[u] },
            );
            for (const [u2, edgeIndex, w] of incoming[u] ?? []) {
                const nd = (row[u] as number) + w;
                if (nd < (row[u2] as number)) {
                    row[u2] = nd;
                    parent[mask]![u2] = u;
                    inQueue.add(u2);
                    const rs = new Map<number, EntityState>(maskStates);
                    rs.set(u2, "visited");
                    rs.set(u, "comparing");
                    const es = new Map<number, EntityState>();
                    es.set(edgeIndex, "active");
                    yield snap(
                        `Add edge ${vertices[u2]} → ${vertices[u]}: ${vertices[u2]} reaches this mask for ${nd}.`,
                        4,
                        rs,
                        es,
                        { mask, vertex: vertices[u2], distance: nd },
                    );
                }
            }
        }
    }

    const rootIndex = index.get(root) ?? 0;
    const cost = dp[full]![rootIndex] as number;

    const usedVertices = new Set<number>([rootIndex]);
    const usedEdges = new Set<string>();
    const stack: Array<[number, number]> = [[full, rootIndex]];
    const seen = new Set<string>();
    while (stack.length > 0) {
        const [mask, v] = stack.pop() as [number, number];
        const key = `${mask}|${v}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const s = split[mask]![v] ?? -1;
        if (s !== -1) {
            stack.push([s, v]);
            stack.push([mask ^ s, v]);
            continue;
        }
        const p = parent[mask]![v] ?? -1;
        if (p !== -1) {
            usedVertices.add(v);
            usedVertices.add(p);
            usedEdges.add(`${v}|${p}`);
            stack.push([mask, p]);
        }
    }

    const finalNodeStates = new Map<number, EntityState>();
    for (const v of usedVertices) finalNodeStates.set(v, "path");
    const finalEdgeStates = new Map<number, EntityState>();
    edgeList.forEach(([u, v], i) => {
        if (usedEdges.has(`${index.get(u)}|${index.get(v)}`)) finalEdgeStates.set(i, "path");
    });

    yield snap(
        Number.isFinite(cost)
            ? `Cheapest arborescence from ${root} reaching all terminals costs ${cost}.`
            : `No arborescence from ${root} reaches all terminals.`,
        5,
        finalNodeStates,
        finalEdgeStates,
        { cost: Number.isFinite(cost) ? cost : -1 },
    );

    yield snap(
        Number.isFinite(cost)
            ? `Done: ${usedEdges.size} directed edges span the terminals from ${root}.`
            : `Done: the terminals are not all reachable from ${root}.`,
        6,
        finalNodeStates,
        finalEdgeStates,
        {
            cost: Number.isFinite(cost) ? cost : -1,
            treeEdges: [...usedEdges].map((e) => {
                const [a, b] = e.split("|").map(Number) as [number, number];
                return `${vertices[a]}→${vertices[b]}`;
            }),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Build trees rooted at a vertex and indexed by which terminals they already reach. Two trees rooted at the same vertex can be merged, and an edge u→v lets the root move from v to u while keeping the same terminal set.",
        invariants: [
            "dp[mask][v] is an upper bound on the cheapest arborescence rooted at v reaching mask.",
            "Merges combine disjoint terminal masks.",
            "Propagation follows edges backward, from the target to the source.",
        ],
        correctness:
            "Consider an optimal arborescence for mask rooted at v. If v has two or more children that lead to different terminal subsets, it splits into two subtrees whose masks partition mask, covered by the merge step. If v has a single outgoing edge v→u, the same tree is rooted at u plus that edge, covered by propagation. Induction over mask size and path length proves dp is exact, so the root entry is the optimum.",
        complexityRationale:
            "All submask pairs across masks total O(3^k), each scanning V roots. Every mask runs one Dijkstra over the reversed graph in O((V + E) log V). The table stores 2^k · V distances plus the reconstruction records.",
        uses: [
            "Multicast and content distribution from one source",
            "Network design with directed links and required sinks",
            "Dependency installation where packages must be reachable",
        ],
        references: [
            "Dreyfus and Wagner, The Steiner problem in graphs (1971)",
            "Charikar et al., Approximation algorithms for directed Steiner problems (1999)",
        ],
        workedExample:
            "Root A with terminals D and E. A-B 2, B-C 1, C-D 2, D-E 3 gives A-B-C-D-E for 8, cheaper than A-B-D-E (9) or A-C-D-E (10).",
    },
    id: "directed-steiner-tree",
    name: "Directed Steiner Tree",
    category: "mst",
    complexity: { time: "O(3^k · V + 2^k · (V + E) log V)", space: "O(2^k · V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 2],
            ["A", "C", 5],
            ["B", "C", 1],
            ["B", "D", 4],
            ["C", "D", 2],
            ["D", "E", 3],
            ["C", "E", 8],
        ],
        root: "A",
        terminals: ["D", "E"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "set dp[0][v] ← 0 for every vertex v",
        "seed dp[1≪i][terminal i] ← 0 for each terminal",
        "for each nonempty terminal mask",
        "  merge: dp[mask][v] ← min(dp[mask][v], dp[part][v] + dp[rest][v])",
        "  propagate backward: dp[mask][u] ← min(dp[mask][u], dp[mask][v] + w(u,v))",
        "answer ← dp[all terminals][root]",
        "done: answer is the cheapest arborescence from root to all terminals",
    ],
};

export default module;
