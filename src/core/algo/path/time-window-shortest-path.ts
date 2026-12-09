/**
 * time-window-shortest-path.ts - Earliest Arrival with Time Windows.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each vertex can only be served inside its [open, close] window. Traveling an
 * edge takes a fixed time; arriving before a window opens means waiting, and
 * arriving after it closes makes that route invalid. Waiting never helps a
 * later departure, so the FIFO property holds and Dijkstra on earliest arrival
 * times is correct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((V + E) log V) with a heap (linear scan on the small demo)
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The settled vertex is YELLOW (comparing); settled vertices are GREEN.
 *   - The edge under test is BLUE (active); the final route is CYAN (path).
 *   - Vertices rejected by a closed window flash RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A vertex is settled with its earliest feasible arrival time.
 *   - Waiting only happens when arrival precedes an opening time.
 *   - An arrival after the closing time is discarded, not clamped.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TwInput {
    vertices?: string[];
    windows?: Record<string, [number, number]>;
    edges?: Array<[string, string, number]>;
    start?: string;
    target?: string;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TwInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D"];
    const windows: Record<string, [number, number]> = task.windows ?? {
        A: [0, 10],
        B: [2, 8],
        C: [5, 12],
        D: [0, 20],
    };
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 1],
        ["A", "C", 6],
        ["B", "C", 1],
        ["B", "D", 10],
        ["C", "D", 3],
    ];
    const start = task.start ?? "A";
    const target = task.target ?? "D";

    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const windowOf = (vertex: string): [number, number] =>
        windows[vertex] ?? [0, Number.POSITIVE_INFINITY];
    const adjacency: Array<Array<{ to: number; weight: number; edgeId: number }>> = Array.from(
        { length: vertices.length },
        () => [],
    );
    edgeList.forEach(([a, b, weight], edgeId) => {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) return;
        adjacency[ia]?.push({ to: ib, weight, edgeId });
    });

    const arrival = new Array<number>(vertices.length).fill(Number.POSITIVE_INFINITY);
    const prev = new Array<number>(vertices.length).fill(-1);
    const settled = new Array<boolean>(vertices.length).fill(false);
    const startIdx = index.get(start) ?? 0;
    const targetIdx = index.get(target) ?? vertices.length - 1;

    let step = 0;
    let current = startIdx;
    let candidate = Number.POSITIVE_INFINITY;
    let activeEdge = -1;
    let pathEdges = new Set<number>();

    const snap = (
        description: string,
        codeLineNumber: number,
        rejected: Set<number> = new Set(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = vertices.map((vertex, i) => {
            let state: EntityState = "unvisited";
            if (i === current) state = "comparing";
            else if (rejected.has(i)) state = "error";
            else if (settled[i]) state = "sorted";
            else if (Number.isFinite(arrival[i])) state = "active";
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label: vertex,
                value: Number.isFinite(arrival[i]) ? (arrival[i] as number) : -1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    open: windowOf(vertex)[0],
                    close: Number.isFinite(windowOf(vertex)[1]) ? windowOf(vertex)[1] : -1,
                },
            };
        });
        const edges: VisualEdge[] = edgeList.map(([a, b, weight], edgeId) => ({
            id: `edge-${edgeId}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(weight),
            state: pathEdges.has(edgeId) ? "path" : edgeId === activeEdge ? "comparing" : "idle",
            directed: true,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                current: vertices[current] as string,
                arrival: Number.isFinite(arrival[current]) ? (arrival[current] as number) : -1,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Earliest arrival with time windows from ${start} to ${target}; each vertex accepts visits only inside its window.`,
        0,
    );

    const [startOpen, startClose] = windowOf(start);
    arrival[startIdx] = Math.max(0, startOpen);
    if (arrival[startIdx] > startClose) arrival[startIdx] = Number.POSITIVE_INFINITY;
    current = startIdx;
    yield snap(
        `Initialize: arrival[${start}] = ${Number.isFinite(arrival[startIdx]) ? arrival[startIdx] : "infeasible"}, all others infinite.`,
        1,
    );

    while (true) {
        let u = -1;
        for (let i = 0; i < vertices.length; i += 1) {
            if (
                !settled[i] &&
                Number.isFinite(arrival[i]) &&
                (u === -1 || (arrival[i] as number) < (arrival[u] as number))
            )
                u = i;
        }
        if (u === -1) break;
        settled[u] = true;
        current = u;
        yield snap(`Pop ${vertices[u]} at earliest arrival ${arrival[u]}.`, 2);
        if (u === targetIdx) break;
        yield snap(`Scan the outgoing edges of ${vertices[u]}.`, 3);
        for (const edge of adjacency[u] ?? []) {
            const [open, close] = windowOf(vertices[edge.to] as string);
            candidate = (arrival[u] as number) + edge.weight;
            const waited = candidate < open;
            activeEdge = edge.edgeId;
            if (waited) candidate = open;
            yield snap(
                `Edge ${vertices[u]}-${vertices[edge.to]} (${edge.weight}): candidate ${arrival[u]} + ${edge.weight} = ${(arrival[u] as number) + edge.weight}${waited ? `, wait until ${open}` : ""}.`,
                4,
            );
            if (candidate <= close && candidate < (arrival[edge.to] as number)) {
                arrival[edge.to] = candidate;
                prev[edge.to] = u;
                yield snap(`Accept: arrival[${vertices[edge.to]}] ← ${candidate}.`, 5);
            } else {
                yield snap(
                    `Reject: ${candidate} is ${candidate > close ? `after the closing time ${close}` : "not earlier than the known arrival"}.`,
                    5,
                    candidate > close ? new Set([edge.to]) : new Set(),
                );
            }
        }
        activeEdge = -1;
    }

    if (Number.isFinite(arrival[targetIdx])) {
        const edges = new Set<number>();
        let cursor = targetIdx;
        while (prev[cursor] !== -1) {
            const from = prev[cursor] as number;
            const edgeId = edgeList.findIndex(
                ([a, b]) => a === vertices[from] && b === vertices[cursor],
            );
            if (edgeId >= 0) edges.add(edgeId);
            cursor = from;
        }
        pathEdges = edges;
    }

    yield snap(
        Number.isFinite(arrival[targetIdx])
            ? `Done: earliest feasible arrival at ${target} is ${arrival[targetIdx]}.`
            : `Done: ${target} cannot be reached inside its time window.`,
        6,
        new Set(),
        {
            arrivalTarget: Number.isFinite(arrival[targetIdx])
                ? (arrival[targetIdx] as number)
                : -1,
            final: true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Time windows turn travel into a scheduling problem: you may arrive early (and wait) but never late. Waiting is harmless because leaving later cannot make you arrive earlier on a fixed-time edge, so the earliest arrival at each vertex dominates every later one. That is exactly the condition Dijkstra needs.",
        invariants: [
            "Settled vertices hold their final earliest arrival.",
            "Every tentative arrival respects the vertex window.",
            "Relaxing an edge never produces a time earlier than the current arrival.",
        ],
        correctness:
            "The relaxation computes the earliest time the head can be served after leaving the tail at its earliest time, waiting for the window if needed. Because edge travel times are fixed, any later departure arrives no earlier, so the FIFO property holds and the greedy extraction of the minimum tentative time is safe. Discarding arrivals after a closing time is correct since the window is a hard constraint.",
        complexityRationale:
            "Each vertex is settled once and each edge is relaxed from its settled tail, so with a heap the time is O((V + E) log V). The demo uses a linear scan for the minimum, giving O(V^2 + E). Space is O(V + E).",
        uses: [
            "Delivery and service routing with appointment windows",
            "Transit planning where stops open and close",
            "Scheduling tasks on machines with availability windows",
        ],
        references: [
            "Dijkstra, A Note on Two Problems in Connexion with Graphs, 1959",
            "Desrosiers, Dumas, Solomon, and Soumis, Time Constrained Routing and Scheduling, 1995",
        ],
        workedExample:
            "Window A[0,10], B[2,8], C[5,12], D[0,20], edges A-B 1, A-C 6, B-C 1, B-D 10, C-D 3. At A time 0, B is reached at 1 but opens at 2, so B=2; C=6. From B, C improves to 5 and D becomes 12. From C, D improves to 8, which is optimal.",
    },
    id: "time-window-shortest-path",
    name: "Time-Window Shortest Path",
    category: "shortest-path",
    complexity: { time: "O((V + E) log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D"],
        windows: {
            A: [0, 10],
            B: [2, 8],
            C: [5, 12],
            D: [0, 20],
        },
        edges: [
            ["A", "B", 1],
            ["A", "C", 6],
            ["B", "C", 1],
            ["B", "D", 10],
            ["C", "D", 3],
        ],
        start: "A",
        target: "D",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, travel times, and each vertex's [open, close] window",
        "arrival[s] ← max(0, open[s]); every other arrival is infinite",
        "while the priority queue is nonempty: pop the vertex u with the smallest arrival",
        "for each edge u→v with travel time t:",
        "  cand ← arrival[u] + t; if cand < open[v] wait until open[v]",
        "  if cand ≤ close[v] and cand < arrival[v]: set arrival[v] ← cand",
        "done: arrival[t] is the earliest feasible arrival time",
    ],
};

export default module;
