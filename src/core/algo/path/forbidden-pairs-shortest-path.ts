/**
 * forbidden-pairs-shortest-path.ts – Shortest Path with Forbidden Pairs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Some routes are illegal not because of a single edge but because two
 * vertices may not both appear on the path – a classic constraint in crew
 * scheduling, network policy, and vehicle routing. The algorithm expands the
 * state to (vertex, set of constrained vertices already used) and runs
 * Dijkstra over that product graph. A move that would complete a forbidden
 * pair is rejected; every other move inherits the enlarged set.
 *
 * Only vertices that occur in some forbidden pair need a bit, so the state
 * space is V · 2^c for c constrained vertices.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V · 2^c · (E log(V · 2^c)))
 *   Space: O(V · 2^c)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current state's vertex is YELLOW (comparing).
 *   - Used constrained vertices are ORANGE (visited).
 *   - Forbidden-pair constraints are RED edges labeled "forbidden".
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Weights must be nonnegative.
 *   - The state set makes the search exact, not a heuristic.
 *   - Without forbidden pairs it reduces to ordinary Dijkstra.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    start?: string;
    target?: string;
    forbiddenPairs?: Array<[string, string]>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 2],
        ["B", "D", 2],
        ["A", "C", 1],
        ["C", "D", 5],
        ["B", "C", 1],
        ["A", "D", 10],
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "D";
    const forbiddenPairs: Array<[string, string]> = task.forbiddenPairs ?? [["B", "D"]];

    const collected = new Set<string>();
    for (const [u, v] of edgeList) {
        collected.add(u);
        collected.add(v);
    }
    collected.add(start);
    collected.add(target);
    for (const [u, v] of forbiddenPairs) {
        collected.add(u);
        collected.add(v);
    }
    const vertices = (task.vertices ?? [...collected]).slice().sort();

    // Unique cheapest undirected adjacency.
    const weightOf = new Map<string, number>();
    for (const [u, v, w] of edgeList) {
        if (u === v) continue;
        const key = u < v ? `${u}|${v}` : `${v}|${u}`;
        weightOf.set(key, Math.min(weightOf.get(key) ?? Infinity, w));
    }
    const adjacency = new Map<string, Array<[string, number]>>();
    for (const v of vertices) adjacency.set(v, []);
    for (const [key, w] of weightOf) {
        const [a, b] = key.split("|");
        if (!a || !b) continue;
        adjacency.get(a)?.push([b, w]);
        adjacency.get(b)?.push([a, w]);
    }
    for (const list of adjacency.values()) {
        list.sort((x, y) => x[0].localeCompare(y[0]));
    }

    const pairs = forbiddenPairs
        .filter(([a, b]) => a !== b)
        .map(([a, b]) => (a < b ? [a, b] : [b, a]) as [string, string]);
    const constrained = [...new Set(pairs.flat())].sort();
    const bitOf = new Map(constrained.map((v, i) => [v, 1 << i]));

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
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const realEdges: VisualEdge[] = [...weightOf.entries()].map(([key, w], i) => {
        const [a, b] = key.split("|");
        return {
            id: `edge-${i}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(w),
            state: "idle",
            directed: false,
        };
    });
    const pairEdges: VisualEdge[] = pairs.map(([a, b], i) => ({
        id: `forbid-${i}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "forbidden",
        state: "error",
        directed: false,
    }));

    const setNode = (v: string, state: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = state;
    };
    const clear = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of realEdges) edge.state = "idle";
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: [...realEdges.map((e) => ({ ...e })), ...pairEdges.map((e) => ({ ...e }))],
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const keyOf = (v: string, mask: number): string => `${v}|${mask}`;
    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    const settled = new Set<string>();
    const heap: string[] = [];

    const startMask = bitOf.get(start) ?? 0;
    const startKey = keyOf(start, startMask);
    dist.set(startKey, 0);
    prev.set(startKey, null);
    heap.push(startKey);

    // Frame for pseudocode line 0: the constrained graph.
    clear();
    setNode(start, "comparing");
    yield snap(
        `Shortest path ${start} → ${target} with ${pairs.length} forbidden pair${pairs.length === 1 ? "" : "s"}; ${constrained.length} vertices need a state bit.`,
        0,
        { distance: -1, forbidden: pairs.length, states: 1 },
    );

    // Frame for pseudocode line 1: seed the heap.
    yield snap(
        `Push the start state (${start}, mask 0) with distance 0.`,
        1,
        { distance: 0, forbidden: pairs.length, states: 1 },
    );

    const violates = (w: string, mask: number): boolean => {
        const bit = bitOf.get(w);
        if (bit === undefined) return false;
        for (const [a, b] of pairs) {
            if (a === w) {
                const other = bitOf.get(b);
                if (other !== undefined && (mask & other) !== 0) return true;
            } else if (b === w) {
                const other = bitOf.get(a);
                if (other !== undefined && (mask & other) !== 0) return true;
            }
        }
        return false;
    };

    let targetKey: string | null = null;
    let pops = 0;

    while (heap.length > 0) {
        // Extract the minimum by linear scan; the state space stays small.
        let pick = 0;
        for (let i = 1; i < heap.length; i += 1) {
            if ((dist.get(heap[i] ?? "") ?? Infinity) < (dist.get(heap[pick] ?? "") ?? Infinity)) {
                pick = i;
            }
        }
        const key = heap.splice(pick, 1)[0];
        if (key === undefined) continue;
        const d = dist.get(key) ?? Infinity;
        if (settled.has(key)) continue;
        settled.add(key);
        pops += 1;

        const [vertexPart, maskPart] = key.split("|");
        const vertex = vertexPart ?? "";
        const mask = Number(maskPart ?? 0);

        clear();
        setNode(vertex, "comparing");
        for (const [v, bit] of bitOf) {
            if ((mask & bit) !== 0) setNode(v, "visited");
        }
        yield snap(
            `Pop (${vertex}, mask ${mask}) at distance ${d}.`,
            2,
            { distance: d, forbidden: pairs.length, states: settled.size, pops },
        );

        if (vertex === target) {
            targetKey = key;
            break;
        }

        for (const [next, w] of adjacency.get(vertex) ?? []) {
            const edge = realEdges.find(
                (e) =>
                    (e.sourceId === `node-${vertex}` && e.targetId === `node-${next}`) ||
                    (e.sourceId === `node-${next}` && e.targetId === `node-${vertex}`),
            );
            if (edge) edge.state = "active";
            yield snap(
                `Consider ${vertex} → ${next} (weight ${w}) from mask ${mask}.`,
                3,
                { distance: d + w, forbidden: pairs.length, states: settled.size },
            );
            if (violates(next, mask)) {
                if (edge) edge.state = "error";
                yield snap(
                    `Skip ${next}: it completes a forbidden pair with an already-used vertex.`,
                    4,
                    { distance: d, forbidden: pairs.length, states: settled.size },
                );
                continue;
            }
            const nextMask = mask | (bitOf.get(next) ?? 0);
            const nextKey = keyOf(next, nextMask);
            const candidate = d + w;
            if (candidate < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, candidate);
                prev.set(nextKey, key);
                heap.push(nextKey);
                setNode(next, "comparing");
                yield snap(
                    `Relax (${next}, mask ${nextMask}) to ${candidate}.`,
                    5,
                    { distance: candidate, forbidden: pairs.length, states: settled.size },
                );
            }
        }
    }

    // Frame for pseudocode line 6: the search stopped.
    yield snap(
        targetKey ? `${target} settled – the shortest allowed state is final.` : "Heap empty – no allowed path exists.",
        6,
        { distance: targetKey ? (dist.get(targetKey) ?? -1) : -1, forbidden: pairs.length, states: settled.size },
    );

    // Reconstruct the path from the settled target state.
    const path: string[] = [];
    let cursor: string | null = targetKey;
    while (cursor !== null) {
        path.unshift((cursor.split("|")[0] ?? "") as string);
        cursor = prev.get(cursor) ?? null;
    }

    clear();
    if (targetKey) {
        for (const v of path) setNode(v, "path");
        for (let i = 0; i + 1 < path.length; i += 1) {
            const edge = realEdges.find(
                (e) =>
                    (e.sourceId === `node-${path[i]}` && e.targetId === `node-${path[i + 1]}`) ||
                    (e.sourceId === `node-${path[i + 1]}` && e.targetId === `node-${path[i]}`),
            );
            if (edge) edge.state = "path";
        }
    }

    // Frame for pseudocode line 7: the answer.
    yield snap(
        targetKey
            ? `Shortest allowed path ${path.join(" → ")} costs ${dist.get(targetKey)}.`
            : `No allowed path from ${start} to ${target}.`,
        7,
        {
            distance: targetKey ? (dist.get(targetKey) ?? -1) : -1,
            forbidden: pairs.length,
            path: path.join("→"),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Track not just where you are but which constrained vertices you have already touched. That set is a bitmask, so the search runs Dijkstra on states (vertex, mask). Moving to a vertex that would complete a forbidden pair is simply an illegal transition.",
        invariants: [
            "The mask contains exactly the constrained vertices on the current path.",
            "Every settled state has its final shortest distance.",
            "No transition ever creates a mask containing both ends of a forbidden pair.",
        ],
        correctness:
            "The product graph has one node per legal (vertex, used-set) combination. Its edges mirror the original edges with an updated mask, and forbidden completions are omitted. Any legal path maps to a path in the product graph with the same weight, and vice versa. Dijkstra on a nonnegative product graph therefore returns the exact shortest legal path.",
        complexityRationale:
            "There are V · 2^c states for c constrained vertices, and each state scans its vertex's edges once with a heap operation per relaxation, giving O(V 2^c (E log(V 2^c))) time and O(V 2^c) space.",
        uses: [
            "Routing with incompatible crew or equipment pairs",
            "Network policy where two services may not appear on one path",
            "Constraint-aware navigation and scheduling",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 24",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs, 1959",
        ],
        workedExample:
            "With edges A-B 2, B-D 2, A-C 1, C-D 5 and forbidden pair B-D: the unconstrained path A-B-D costs 4, but it uses both B and D. The state search instead reaches D through A-C-D for 6, or A-B-C-D for 8, and reports 6.",
    },
    id: "forbidden-pairs-shortest-path",
    name: "Shortest Path with Forbidden Pairs",
    category: "shortest-path",
    complexity: { time: "O(V·2^c·E log(V·2^c))", space: "O(V·2^c)" },
    defaultInput: {
        edges: [
            ["A", "B", 2],
            ["B", "D", 2],
            ["A", "C", 1],
            ["C", "D", 5],
            ["B", "C", 1],
            ["A", "D", 10],
        ],
        vertices: ["A", "B", "C", "D"],
        start: "A",
        target: "D",
        forbiddenPairs: [["B", "D"]],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "state ← (start, used constrained vertices = ∅), dist ← 0",
        "push the start state into a min-heap",
        "pop the state with the smallest distance",
        "for each neighbor w of the current vertex",
        "  if w completes a forbidden pair with a used vertex: skip it",
        "  otherwise relax state (w, used ∪ {w}) with distance + weight",
        "repeat until the target is settled or the heap empties",
        "done: report the shortest allowed path and its cost",
    ],
};

export default module;
