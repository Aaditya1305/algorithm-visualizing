/**
 * critical-path-method.ts – Critical Path Method (CPM)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CPM schedules the activities of a project modeled as a DAG. Each vertex is
 * an activity with a duration; edges are precedence constraints. A forward
 * pass computes the earliest start (ES) and earliest finish (EF) of every
 * activity. A backward pass computes the latest finish (LF) and latest start
 * (LS). The slack LS − ES says how long an activity may slip without delaying
 * the project. Activities with zero slack form the critical path, which is the
 * longest path through the DAG and fixes the project duration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V + E) once the DAG is topologically ordered
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The activity being processed is YELLOW (comparing).
 *   - Activities with zero slack turn GREEN (sorted) at the end.
 *   - Precedence edges are directed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The project duration equals the length of the longest source-to-sink path.
 *   - Every activity on a longest path has zero slack.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Precedence = [string, string];

interface CpmTask {
    vertices?: string[];
    edges?: Precedence[];
    durations?: Record<string, number>;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CpmTask | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: Precedence[] = task.edges ?? [
        ["A", "B"],
        ["A", "C"],
        ["B", "D"],
        ["C", "D"],
        ["D", "E"],
    ];
    const durations: Record<string, number> = task.durations ?? { A: 3, B: 2, C: 4, D: 3, E: 2 };

    const duration = (v: string): number => durations[v] ?? 1;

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
    const edges: VisualEdge[] = edgeList.map(([from, to], index) => ({
        id: `edge-${index}-${from}-${to}`,
        sourceId: `node-${from}`,
        targetId: `node-${to}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    const successors = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const predecessors = new Map<string, string[]>(vertices.map((v) => [v, []]));
    const indegree = new Map<string, number>(vertices.map((v) => [v, 0]));
    for (const [u, v] of edgeList) {
        successors.get(u)?.push(v);
        predecessors.get(v)?.push(u);
        indegree.set(v, (indegree.get(v) ?? 0) + 1);
    }

    // Deterministic Kahn topological order: ready vertices in input order.
    const topo: string[] = [];
    const ready = vertices.filter((v) => (indegree.get(v) ?? 0) === 0);
    const pending = new Map(indegree);
    while (ready.length > 0) {
        ready.sort((a, b) => vertices.indexOf(a) - vertices.indexOf(b));
        const v = ready.shift() as string;
        topo.push(v);
        for (const w of successors.get(v) ?? []) {
            const left = (pending.get(w) ?? 0) - 1;
            pending.set(w, left);
            if (left === 0) {
                ready.push(w);
            }
        }
    }

    const start = topo[0] ?? vertices[0] ?? "";
    const end = topo[topo.length - 1] ?? start;

    const es = new Map<string, number>(vertices.map((v) => [v, 0]));
    const ef = new Map<string, number>(vertices.map((v) => [v, 0]));
    const lf = new Map<string, number>(vertices.map((v) => [v, 0]));
    const ls = new Map<string, number>(vertices.map((v) => [v, 0]));
    const slack = new Map<string, number>(vertices.map((v) => [v, 0]));

    let step = 0;
    let projectDuration = 0;
    const critical: string[] = [];

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        es: Object.fromEntries([...es].map(([k, val]) => [k, val])),
        ef: Object.fromEntries([...ef].map(([k, val]) => [k, val])),
        lf: Object.fromEntries([...lf].map(([k, val]) => [k, val])),
        ls: Object.fromEntries([...ls].map(([k, val]) => [k, val])),
        slack: Object.fromEntries([...slack].map(([k, val]) => [k, val])),
        projectDuration,
        ...extra,
    });

    const emit = (
        description: string,
        codeLineNumber: number,
        current: string | null,
        activeEdge: Precedence | null,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = String(node.metadata.label);
            const zeroSlack = critical.includes(label);
            let state: EntityState = "unvisited";
            if (label === current) {
                state = "comparing";
            } else if (zeroSlack) {
                state = "sorted";
            } else if (es.get(label) !== undefined) {
                state = "visited";
            }
            node.state = state;
            const esv = es.get(label);
            const efv = ef.get(label);
            node.label = efv !== undefined && efv > 0 ? `${label} ${esv}..${efv}` : label;
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            const pair = edgeList[i];
            if (edge && pair) {
                edge.state =
                    activeEdge && activeEdge[0] === pair[0] && activeEdge[1] === pair[1]
                        ? "active"
                        : "idle";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: meta(extra),
        };
        step += 1;
        return frame;
    };

    yield emit(`CPM on ${vertices.length} activities – topological order ${topo.join(" → ")}.`, 0, null, null, {
        topologicalOrder: topo.join("→"),
    });

    yield emit("Initialize the earliest start of every activity to 0.", 1, null, null);

    // Forward pass: earliest starts.
    for (const v of topo) {
        for (const w of successors.get(v) ?? []) {
            const candidate = (es.get(v) ?? 0) + duration(v);
            if (candidate > (es.get(w) ?? 0)) {
                es.set(w, candidate);
            }
            yield emit(
                `Relax ${v} → ${w}: ES[${w}] = max(${es.get(w)}, ${es.get(v)} + ${duration(v)}) = ${es.get(w)}.`,
                2,
                w,
                [v, w],
            );
        }
    }

    for (const v of topo) {
        ef.set(v, (es.get(v) ?? 0) + duration(v));
        projectDuration = Math.max(projectDuration, ef.get(v) ?? 0);
        yield emit(
            `Earliest finish of ${v}: EF = ${es.get(v)} + ${duration(v)} = ${ef.get(v)}.`,
            3,
            v,
            null,
        );
    }

    // Backward pass: latest finishes.
    for (const v of vertices) {
        lf.set(v, projectDuration);
    }
    for (let i = topo.length - 1; i >= 0; i -= 1) {
        const v = topo[i] as string;
        for (const w of successors.get(v) ?? []) {
            const candidate = (lf.get(w) ?? projectDuration) - duration(w);
            if (candidate < (lf.get(v) ?? projectDuration)) {
                lf.set(v, candidate);
            }
            yield emit(
                `Backward from ${v} → ${w}: LF[${v}] = min(${lf.get(v)}, LF[${w}] − ${duration(w)}) = ${lf.get(v)}.`,
                4,
                v,
                [v, w],
            );
        }
        if ((successors.get(v) ?? []).length === 0) {
            lf.set(v, projectDuration);
            yield emit(`${v} is a sink – its latest finish is the project duration ${projectDuration}.`, 4, v, null);
        }
    }

    for (const v of vertices) {
        ls.set(v, (lf.get(v) ?? 0) - duration(v));
        yield emit(`Latest start of ${v}: LS = LF − ${duration(v)} = ${ls.get(v)}.`, 5, v, null);
    }

    for (const v of topo) {
        const value = (ls.get(v) ?? 0) - (es.get(v) ?? 0);
        slack.set(v, value);
        if (value === 0) {
            critical.push(v);
        }
        yield emit(
            `Slack of ${v}: LS − ES = ${ls.get(v)} − ${es.get(v)} = ${value}${value === 0 ? " (critical)" : ""}.`,
            6,
            v,
            null,
        );
    }

    const criticalPath = critical.join(" → ");
    yield emit(
        `Done: project duration ${projectDuration}, critical path ${criticalPath || start}.`,
        7,
        null,
        null,
        { criticalPath },
    );
}

/** The Critical Path Method module, registered with the engine. */
const module: AlgorithmModule = {
    id: "critical-path-method",
    name: "Critical Path Method",
    category: "shortest-path",
    complexity: { time: "O(V + E)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B"],
            ["A", "C"],
            ["B", "D"],
            ["C", "D"],
            ["D", "E"],
        ],
        durations: { A: 3, B: 2, C: 4, D: 3, E: 2 },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "topologically order the activities of the project DAG",
        "set ES[v] ← 0 for every vertex",
        "forward pass: for v in topological order, ES[v] ← max over predecessors u of ES[u] + dur[u]",
        "EF[v] ← ES[v] + dur[v] for every vertex",
        "backward pass: LF[end] ← EF[end]; for v in reverse order, LF[v] ← min over successors w of LF[w] − dur[w]",
        "LS[v] ← LF[v] − dur[v]",
        "slack[v] ← LS[v] − ES[v]; mark v critical when slack[v] = 0",
        "done: project duration is EF[end] and zero-slack vertices form the critical path",
    ],
    education: {
        intuition:
            "A project is a network of activities with durations and precedence constraints. The earliest each activity can start follows from its predecessors; the latest it may finish follows from its successors. The gap between the two is the slack, and the activities with no slack are exactly the ones on the longest path, so any delay there delays the whole project.",
        invariants: [
            "ES[v] is the length of the longest path from a source to v.",
            "LF[v] is the latest time v can finish without delaying the project.",
            "slack[v] = LS[v] − ES[v] is nonnegative for every activity.",
        ],
        correctness:
            "The forward pass relaxes every edge in topological order, so when v is processed all of its predecessors already hold their final earliest values; by induction ES[v] is the longest source-to-v path. The backward pass is the same argument on the reversed DAG, giving the shortest v-to-sink distance from the deadline. An activity lies on some longest path exactly when its earliest and latest schedules coincide, which is precisely slack zero.",
        complexityRationale:
            "Topological sorting and each pass touch every vertex and edge a constant number of times, so the total work is O(V + E). The four schedule arrays and the graph use O(V + E) space.",
        uses: [
            "Construction and engineering project scheduling",
            "Build systems and dependency planners",
            "Determining which tasks can slip without delaying a deadline",
        ],
        references: [
            "Kelley and Walker, Critical-path planning and scheduling (1959)",
            "CLRS, Introduction to Algorithms, Chapter 24 (longest paths in a DAG)",
        ],
        workedExample:
            "Activities A=3, B=2, C=4, D=3, E=2 with A before B and C, both before D, D before E. The longest path is A-C-D-E with length 12, so the project lasts 12 time units and those four activities have zero slack. B has ES 3, LS 5, hence slack 2 and may start two units late.",
    },
};

export default module;
