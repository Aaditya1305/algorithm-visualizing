/**
 * luby-maximal-independent-set.ts - Luby's Parallel Maximal Independent Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A maximal independent set (MIS) is a set of vertices with no edge between two
 * members, and with every outside vertex adjacent to a member. Luby's algorithm
 * builds one in parallel rounds. Each round gives every remaining vertex a
 * random priority, selects the vertices that are local maxima among their
 * remaining neighbors, adds them to the set, and deletes them together with
 * all their neighbors. A vertex is always deleted or selected within a
 * logarithmic number of rounds with high probability, because at least a
 * constant fraction of the remaining vertices is selected or eliminated each
 * round in expectation. This module uses a seeded generator so the frames are
 * reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log n) rounds with high probability, O(m) work per round
 *   Space: O(n + m) for the graph and the per-round priority array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Nodes are graph vertices; edges are undirected links.
 *   - Local maxima are yellow, chosen vertices turn green, and removed
 *     neighbors turn gray.
 *   - Metadata tracks the round, priorities, selection, and the growing set.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MisInput {
    n?: number;
    edges?: number[][];
    seed?: number;
}

const DEFAULT_N = 8;
const DEFAULT_EDGES = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [1, 5], [2, 6]];

/** Small deterministic generator so the random priorities are reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeNodes(
    n: number,
    remaining: boolean[],
    inSet: boolean[],
    selected: Set<number>,
): VisualEntity[] {
    return Array.from({ length: n }, (_, v) => {
        let state: EntityState = "idle";
        if (inSet[v]) state = "sorted";
        else if (selected.has(v)) state = "comparing";
        else if (!remaining[v]) state = "visited";
        return {
            id: `node-${v}`,
            type: "node",
            label: String(v),
            value: v,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: v, remaining: remaining[v] ?? false, inSet: inSet[v] ?? false },
        };
    });
}

function makeEdges(edges: number[][], inSet: boolean[]): VisualEdge[] {
    return edges.map(([u, v], index) => {
        const both = Boolean(inSet[u]) && Boolean(inSet[v]);
        return {
            id: `edge-${index}-${u}-${v}`,
            sourceId: `node-${u}`,
            targetId: `node-${v}`,
            label: "",
            state: both ? "error" : (inSet[u] ?? false) || (inSet[v] ?? false) ? "sorted" : "idle",
            directed: false,
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MisInput | null) ?? {};
    const n = typeof task.n === "number" && task.n > 0 ? Math.min(24, Math.floor(task.n)) : DEFAULT_N;
    const rawEdges = Array.isArray(task.edges) ? task.edges : DEFAULT_EDGES;
    const edges = rawEdges
        .filter((edge) => Array.isArray(edge) && edge.length === 2)
        .map(([u, v]) => [Math.floor(Number(u)), Math.floor(Number(v))] as [number, number])
        .filter(([u, v]) => u >= 0 && u < n && v >= 0 && v < n && u !== v);
    const seed = typeof task.seed === "number" ? task.seed : 12345;
    const rand = mulberry32(seed);

    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [u, v] of edges) {
        adjacency[u]?.push(v);
        adjacency[v]?.push(u);
    }

    const remaining: boolean[] = Array.from({ length: n }, () => true);
    const inSet: boolean[] = Array.from({ length: n }, () => false);
    const priorities: number[] = Array.from({ length: n }, () => 0);

    const meta = (round: number, selected: number[]) => ({
        round,
        remaining: remaining.flatMap((flag, v) => (flag ? [v] : [])),
        selected,
        mis: inSet.flatMap((flag, v) => (flag ? [v] : [])),
        priorities: [...priorities],
    });

    yield {
        stepNumber: 0,
        entities: makeNodes(n, remaining, inSet, new Set()),
        edges: makeEdges(edges, inSet),
        description: `Graph with ${n} vertices and ${edges.length} edges; find a maximal independent set.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: meta(0, []),
    };

    let step = 1;
    let round = 0;
    while (remaining.some(Boolean)) {
        round += 1;
        for (let v = 0; v < n; v += 1) {
            priorities[v] = remaining[v] ? rand() : -1;
        }
        yield {
            stepNumber: step,
            entities: makeNodes(n, remaining, inSet, new Set()),
            edges: makeEdges(edges, inSet),
            description: `Round ${round}: every remaining vertex draws a fresh random priority.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: meta(round, []),
        };
        step += 1;

        const selected: number[] = [];
        for (let v = 0; v < n; v += 1) {
            if (!remaining[v]) continue;
            const own = priorities[v] ?? 0;
            let isMaximum = true;
            for (const u of adjacency[v] ?? []) {
                if (!remaining[u]) continue;
                const other = priorities[u] ?? 0;
                if (other > own || (other === own && u > v)) {
                    isMaximum = false;
                    break;
                }
            }
            if (isMaximum) selected.push(v);
        }

        const selectedSet = new Set(selected);
        yield {
            stepNumber: step,
            entities: makeNodes(n, remaining, inSet, selectedSet),
            edges: makeEdges(edges, inSet),
            description: `${selected.length} local maximum(a) selected: ${selected.join(", ") || "none"}.`,
            codeLineNumber: 2,
            layout: "graph",
            meta: meta(round, selected),
        };
        step += 1;

        for (const v of selected) inSet[v] = true;
        yield {
            stepNumber: step,
            entities: makeNodes(n, remaining, inSet, selectedSet),
            edges: makeEdges(edges, inSet),
            description: "Selected vertices join the independent set; their neighbors still remain.",
            codeLineNumber: 3,
            layout: "graph",
            meta: meta(round, selected),
        };
        step += 1;

        for (const v of selected) {
            remaining[v] = false;
            for (const u of adjacency[v] ?? []) remaining[u] = false;
        }
        yield {
            stepNumber: step,
            entities: makeNodes(n, remaining, inSet, new Set()),
            edges: makeEdges(edges, inSet),
            description: `Removed the selected vertices and all their neighbors; ${remaining.filter(Boolean).length} vertex/vertices remain.`,
            codeLineNumber: 4,
            layout: "graph",
            meta: meta(round, selected),
        };
        step += 1;
    }

    const mis = inSet.flatMap((flag, v) => (flag ? [v] : []));
    yield {
        stepNumber: step,
        entities: makeNodes(n, remaining, inSet, new Set()),
        edges: makeEdges(edges, inSet),
        description: `Maximal independent set of size ${mis.length}: ${mis.join(", ")}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { ...meta(round, []), misSize: mis.length, done: true },
    };
}

/** The Luby MIS module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow the independent set in parallel: give everyone a random ticket, let the local winners in, and clear the winners plus their neighbors from the board. Randomness avoids the worst case where a bad fixed order lets a tiny set block most of the graph. Each round removes a constant fraction in expectation, so the board empties in logarithmically many rounds.",
        invariants: [
            "No two vertices in the set share an edge.",
            "Every removed vertex is either in the set or adjacent to a member.",
            "A selected vertex has the largest priority among its remaining neighbors.",
        ],
        correctness:
            "When a vertex is added, all of its neighbors are removed in the same round, so no two added vertices can be adjacent, and later additions only touch vertices that survived, which are non-adjacent to earlier members. Every removed vertex is either selected or a neighbor of a selected vertex. When the loop ends the set is independent and every vertex is covered, which is exactly maximality.",
        complexityRationale:
            "A round scans every edge to compare priorities and to remove neighbors, so each round is O(n + m). The expected number of rounds is O(log n) because a constant fraction of the remaining vertices is removed in expectation each round, giving O((n + m) log n) expected work. The graph, priorities, and flags use O(n + m) space.",
        uses: [
            "Parallel graph coloring and scheduling",
            "Maximal matching and clustering primitives",
            "Selecting non-conflicting tasks in parallel runtimes",
        ],
        references: [
            "Luby, A Simple Parallel Algorithm for the Maximal Independent Set Problem, SIAM J. Comput. 1986",
            "Alon, Babai, and Itai, A Fast and Simple Randomized Parallel Algorithm for the Maximal Independent Set Problem, 1986",
        ],
        workedExample:
            "On an 8-cycle, a round might select vertices 1 and 5 because each beats its two neighbors. Removing them and their neighbors 0, 2, 4, 6 leaves vertices 3 and 7, which are not adjacent, so both are selected next round. The final set {1, 3, 5, 7} is maximal.",
    },
    id: "luby-maximal-independent-set",
    name: "Luby Maximal Independent Set",
    category: "parallel-distributed",
    complexity: { time: "O((n + m) log n) expected", space: "O(n + m)" },
    defaultInput: { n: DEFAULT_N, edges: DEFAULT_EDGES, seed: 12345 },
    visualType: "graph",
    run,
    pseudocode: [
        "place the vertices and edges of the graph",
        "while some vertices remain, assign each a fresh random priority",
        "select every remaining vertex whose priority beats all remaining neighbors",
        "add the selected vertices to the independent set",
        "remove the selected vertices and all their neighbors from the graph",
        "done: report the maximal independent set",
    ],
};

export default module;
