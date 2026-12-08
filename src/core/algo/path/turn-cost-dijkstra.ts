/**
 * turn-cost-dijkstra.ts – Dijkstra on the Edge-State Graph (Turn Costs)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary shortest path charges only for edges. In road networks, though,
 * the expensive part is often the *turn*: going straight is cheap, while a
 * left turn across traffic costs extra. A turn cost depends on three vertices
 * (where you came from, where you are, where you go), so a vertex is no longer
 * enough state to make a greedy decision.
 *
 * The standard fix is to search the *edge-state graph*:
 *
 *   - one state for every directed edge u→v,
 *   - a transition from state u→v to state v→x with cost
 *       length(v→x) + turnPenalty(u, v, x),
 *   - source states are the edges leaving the start,
 *   - the goal is any state arriving at the target.
 *
 * Dijkstra then runs unchanged on this larger graph, because all costs are
 * nonnegative.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E² log E) with a simple queue, O(E log E) with a heap
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge state being expanded is BLUE (active).
 *   - The outgoing edge under consideration is YELLOW (comparing).
 *   - The final route is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Correctness needs nonnegative edge lengths and turn penalties.
 *   - The state space is edges, not vertices: this is the key lesson.
 *   - U-turn penalties fall out naturally as just another turn tuple.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The turn-cost Dijkstra generator.
 *
 * @param input `{ vertices, edges, turns, start, target }`. Each edge is
 *        `[u, v, length]` and each turn is `[from, via, to, penalty]`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string, number]>;
            turns?: Array<[string, string, string, number]>;
            start?: string;
            target?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 1],
        ["A", "B", 1],
        ["B", "T", 1],
        ["S", "B", 3],
        ["A", "T", 4],
    ];
    const turnList: Array<[string, string, string, number]> = task.turns ?? [
        ["A", "B", "T", 10],
    ];
    const start = task.start ?? "S";
    const target = task.target ?? "T";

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
    const edges: VisualEdge[] = edgeList.map(([u, v, length], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(length),
        state: "idle",
        directed: true,
    }));

    const outgoing = new Map<string, number[]>();
    edgeList.forEach(([u], index) => {
        const list = outgoing.get(u) ?? [];
        list.push(index);
        outgoing.set(u, list);
    });

    const turnCost = new Map<string, number>();
    for (const [from, via, to, penalty] of turnList) {
        turnCost.set(`${from}→${via}→${to}`, penalty);
    }

    const dist = new Map<number, number>();
    const previous = new Map<number, number>();
    const settled = new Set<number>();
    const settledVertices = new Set<string>();

    edgeList.forEach(([u, , length], index) => {
        if (u === start) {
            dist.set(index, length);
        }
    });

    let step = 0;
    let popped = 0;
    let relaxations = 0;
    let goalState = -1;

    const frame = (
        description: string,
        line: number,
        active: number[],
        comparing: number[],
        pathEdges: number[],
        extra: Record<string, number | string> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = settledVertices.has(node.label) ? "sorted" : "unvisited";
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            if (!edge) {
                continue;
            }
            edge.state = pathEdges.includes(i)
                ? "path"
                : active.includes(i)
                  ? "active"
                  : comparing.includes(i)
                    ? "comparing"
                    : "idle";
        }
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                distance: goalState === -1 ? -1 : (dist.get(goalState) ?? -1),
                popped,
                relaxations,
                ...extra,
            },
        };
    };

    yield frame(
        `Turn-cost Dijkstra from ${start} to ${target} – states are directed edges.`,
        0,
        [],
        [],
        [],
    );

    yield frame("Enter the priority queue loop over edge states.", 1, [], [], []);

    while (true) {
        // Pick the unsettled state with the smallest distance.
        let best = -1;
        let bestDistance = Infinity;
        for (const [index, d] of dist) {
            if (!settled.has(index) && d < bestDistance) {
                best = index;
                bestDistance = d;
            }
        }
        if (best === -1) {
            break;
        }
        popped += 1;
        settled.add(best);
        const [from, via] = edgeList[best] ?? [];
        if (from) {
            settledVertices.add(from);
        }
        if (via) {
            settledVertices.add(via);
        }
        yield frame(
            `Pop state ${from}→${via} with distance ${bestDistance}.`,
            2,
            [best],
            [],
            [],
        );

        if (via === target) {
            goalState = best;
            yield frame(
                `Reached target ${target} with distance ${bestDistance} – optimal for nonnegative costs.`,
                3,
                [best],
                [],
                [],
            );
            break;
        }

        for (const next of outgoing.get(via ?? "") ?? []) {
            const [, to, length] = edgeList[next] ?? [];
            yield frame(
                `Consider outgoing edge ${via}→${to} (length ${length}).`,
                4,
                [best],
                [next],
                [],
            );
            const penalty = turnCost.get(`${from}→${via}→${to}`) ?? 0;
            yield frame(
                `Turn penalty for ${from}→${via}→${to} is ${penalty}.`,
                5,
                [best],
                [next],
                [],
            );
            const candidate = bestDistance + (length ?? 0) + penalty;
            if (candidate < (dist.get(next) ?? Infinity)) {
                dist.set(next, candidate);
                previous.set(next, best);
                relaxations += 1;
                yield frame(
                    `Relax ${via}→${to}: new distance ${candidate}.`,
                    6,
                    [best],
                    [next],
                    [],
                );
            }
        }
    }

    // Reconstruct the route through predecessor states.
    const pathStates: number[] = [];
    if (goalState !== -1) {
        let cursor = goalState;
        for (let guard = 0; guard <= edgeList.length; guard += 1) {
            pathStates.push(cursor);
            const parent = previous.get(cursor);
            if (parent === undefined) {
                break;
            }
            cursor = parent;
        }
        pathStates.reverse();
    }
    const route: string[] = [];
    if (pathStates.length > 0) {
        route.push(start);
        for (const index of pathStates) {
            route.push(edgeList[index]?.[1] ?? "");
        }
    }

    yield frame(
        goalState === -1
            ? `${target} is unreachable from ${start}.`
            : `Shortest turn-aware route ${route.join(" → ")} with cost ${dist.get(goalState)}.`,
        7,
        [],
        [],
        pathStates,
        { path: route.join("→"), pathCost: goalState === -1 ? -1 : (dist.get(goalState) ?? -1) },
    );
}

/** The turn-cost Dijkstra module, registered with the engine. */
const module: AlgorithmModule = {
    id: "turn-cost-dijkstra",
    name: "Dijkstra with Turn Costs",
    category: "shortest-path",
    complexity: { time: "O(E²)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 1],
            ["A", "B", 1],
            ["B", "T", 1],
            ["S", "B", 3],
            ["A", "T", 4],
        ],
        turns: [["A", "B", "T", 10]],
        start: "S",
        target: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "dist over edge states; source edges start at their lengths",
        "while the priority queue is not empty",
        "pop the smallest state (u→v); skip stale entries",
        "if v = target, stop with this state",
        "for each outgoing edge v→x",
        "turn ← turn penalty for (u, v, x)",
        "if dist[u→v] + w(v→x) + turn < dist[v→x]: relax",
        "done: follow predecessors to reconstruct the route",
    ],
    education: {
        intuition:
            "A turn cost depends on the previous edge, so remembering only the current vertex loses information. Making each directed edge a state restores the Markov property: from state u→v the only relevant history is u and v. The price is a bigger graph, but Dijkstra still works because every transition cost is nonnegative.",
        invariants: [
            "Every settled state has its final shortest distance.",
            "A transition cost is the next edge length plus the turn penalty.",
            "The predecessor chain always forms a valid walk from the start.",
        ],
        correctness:
            "The edge-state graph has one state per directed edge and a transition for every legal continuation. Every walk in the original graph maps to a path in the state graph with exactly the same cost, and vice versa. With nonnegative lengths and penalties, Dijkstra settles states in increasing distance, so the first target state popped is optimal.",
        complexityRationale:
            "The state graph has E states and at most E² transitions in the worst case (each state can continue to many edges). A linear-scan queue gives O(E²) time; a binary heap gives O(E log E) on sparse transition graphs. Distances and predecessors need O(E) space, plus O(V + E) for the drawing entities.",
        uses: [
            "Road routing with turn restrictions and left-turn delays",
            "Robot motion planning where orientation changes cost energy",
            "Network switching where changing protocol or direction has overhead",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, shortest paths",
            "Ahuja, Magnanti, and Orlin, Network Flows, shortest path with turn penalties",
            "Dijkstra, A Note on Two Problems in Connexion with Graphs (1959)",
        ],
        workedExample:
            "Edges S-A 1, S-B 3, A-B 1, B-T 1, A-T 4 with a turn penalty of 10 for A→B→T. Without the turn the route S-A-B-T costs 3. With it, that route costs 13, so the best is S-B-T at 4, beating even the direct-ish S-A-T at 5.",
    },
};

export default module;
