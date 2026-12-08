/**
 * tree-absolute-center.ts – Absolute 1-Center of a Weighted Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * On a tree whose edges have positive lengths, the absolute center is the point
 * (possibly in the interior of an edge) that minimizes the largest distance to
 * any vertex. For trees this point is the midpoint of a diameter, so the
 * algorithm finds a farthest vertex, then another farthest vertex, and walks
 * half the diameter from one endpoint.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V)
 *   Space: O(V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Diameter endpoints are pink; the diameter path is cyan.
 *   - The edge holding the center is highlighted; its offset is in meta.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface TreeTask {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    weights?: Record<string, number>;
}

const DEFAULT_PARENT: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "E",
    H: "G",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G", "H"];
const DEFAULT_WEIGHTS: Record<string, number> = {
    B: 2,
    C: 1,
    D: 3,
    E: 1,
    F: 4,
    G: 2,
    H: 5,
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TreeTask | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(task.parentMap ?? DEFAULT_PARENT),
    );
    const ids = task.ids ?? DEFAULT_IDS;
    const weights = task.weights ?? DEFAULT_WEIGHTS;

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const weightOf = new Map<string, number>();
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent) weightOf.set(id, weights[id] ?? 1);
    }
    for (const edge of edges) {
        const child = edge.targetId.replace("node-", "");
        edge.label = String(weightOf.get(child) ?? 1);
    }

    const adjacency = new Map<string, Array<{ to: string; weight: number }>>(
        ids.map((id) => [id, []]),
    );
    for (const [child, parent] of parentMap) {
        if (!parent || !adjacency.has(child) || !adjacency.has(parent)) continue;
        const weight = weightOf.get(child) ?? 1;
        adjacency.get(child)?.push({ to: parent, weight });
        adjacency.get(parent)?.push({ to: child, weight });
    }
    for (const list of adjacency.values()) list.sort((a, b) => (a.to < b.to ? -1 : 1));

    const edgeWeight = (a: string, b: string): number =>
        adjacency.get(a)?.find((entry) => entry.to === b)?.weight ?? 0;

    let step = 0;

    const snap = (
        description: string,
        line: number,
        states: Record<string, EntityState>,
        edgeStates: Record<string, EntityState> = {},
        meta: Record<string, number | string | boolean | number[] | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n, state: states[String(n.value)] ?? "unvisited" })),
        edges: edges.map((e) => ({
            ...e,
            state:
                edgeStates[`${e.sourceId.replace("node-", "")}-${e.targetId.replace("node-", "")}`] ??
                edgeStates[`${e.targetId.replace("node-", "")}-${e.sourceId.replace("node-", "")}`] ??
                "idle",
        })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield snap("Empty tree – no absolute center exists.", 0, {}, {}, { radius: 0 });
        return;
    }

    yield snap(
        "Weighted tree ready: edge lengths are the numbers on the edges.",
        0,
        Object.fromEntries(ids.map((id) => [id, "unvisited" as EntityState])),
    );
    step += 1;

    const farthestFrom = (start: string): {
        farthest: string;
        distance: Map<string, number>;
        parent: Map<string, string | null>;
    } => {
        const distance = new Map<string, number>([[start, 0]]);
        const parent = new Map<string, string | null>([[start, null]]);
        const stack = [start];
        let farthest = start;
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const { to, weight } of adjacency.get(u) ?? []) {
                if (distance.has(to)) continue;
                distance.set(to, (distance.get(u) as number) + weight);
                parent.set(to, u);
                stack.push(to);
                if ((distance.get(to) as number) > (distance.get(farthest) as number)) {
                    farthest = to;
                }
            }
        }
        return { farthest, distance, parent };
    };

    const start = ids[0] as string;
    const pass1 = farthestFrom(start);
    yield snap(
        `Farthest vertex from ${start} is ${pass1.farthest} at distance ${pass1.distance.get(pass1.farthest)}.`,
        1,
        Object.fromEntries(
            ids.map((id) => [id, id === pass1.farthest ? "comparing" : "visited" as EntityState]),
        ),
    );
    step += 1;

    const pass2 = farthestFrom(pass1.farthest);
    const diameter = pass2.distance.get(pass2.farthest) ?? 0;
    const half = diameter / 2;
    yield snap(
        `Second pass from ${pass1.farthest} reaches ${pass2.farthest}: diameter ${diameter}.`,
        2,
        Object.fromEntries(
            ids.map((id) => [
                id,
                id === pass1.farthest || id === pass2.farthest ? "highlight" : "visited",
            ]),
        ),
        {},
        { diameter },
    );
    step += 1;

    const path: string[] = [];
    let cursor: string | null = pass2.farthest;
    while (cursor !== null) {
        path.push(cursor);
        cursor = pass2.parent.get(cursor) ?? null;
    }
    path.reverse();

    const pathSet = new Set(path);
    const pathEdges: Record<string, EntityState> = {};
    for (let i = 0; i + 1 < path.length; i += 1) {
        pathEdges[`${path[i]}-${path[i + 1]}`] = "path";
    }
    yield snap(
        `Diameter path ${path.join(" → ")} (length ${diameter}).`,
        3,
        Object.fromEntries(
            ids.map((id) => [id, pathSet.has(id) ? "path" : "unvisited" as EntityState]),
        ),
        pathEdges,
        { diameter },
    );
    step += 1;

    let traveled = 0;
    let centerEdge: [string, string] = [path[0] as string, path[1] ?? (path[0] as string)];
    let offset = 0;
    for (let i = 0; i + 1 < path.length; i += 1) {
        const u = path[i] as string;
        const v = path[i + 1] as string;
        const weight = edgeWeight(u, v);
        if (traveled + weight >= half - 1e-12) {
            centerEdge = [u, v];
            offset = half - traveled;
            break;
        }
        traveled += weight;
    }
    yield snap(
        `Walk ${half} from ${path[0]}: the center lies on edge ${centerEdge[0]}-${centerEdge[1]} at offset ${offset.toFixed(3)}.`,
        4,
        Object.fromEntries(
            ids.map((id) => [
                id,
                centerEdge.includes(id) ? "active" : pathSet.has(id) ? "path" : "unvisited",
            ]),
        ),
        { [`${centerEdge[0]}-${centerEdge[1]}`]: "comparing" },
        { radius: half, centerEdge: centerEdge.join("-"), centerOffset: offset },
    );
    step += 1;

    yield snap(
        `Absolute center is ${offset <= 1e-9 ? centerEdge[0] : offset >= edgeWeight(centerEdge[0], centerEdge[1]) - 1e-9 ? centerEdge[1] : `${offset.toFixed(3)} along ${centerEdge[0]}-${centerEdge[1]}`}; radius ${half}.`,
        5,
        Object.fromEntries(
            ids.map((id) => [id, centerEdge.includes(id) ? "sorted" : "visited" as EntityState]),
        ),
        { [`${centerEdge[0]}-${centerEdge[1]}`]: "sorted" },
        {
            radius: half,
            diameter,
            centerEdge: centerEdge.join("-"),
            centerOffset: offset,
            centerPath: path,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A tree is a metric space made of line segments. The point that minimizes the worst distance to a vertex sits in the middle of a longest path, because any longer excursion from it would extend that path.",
        invariants: [
            "The first pass returns an endpoint of some diameter.",
            "The second pass returns the other endpoint and the exact diameter length.",
            "The midpoint of a diameter minimizes the maximum distance.",
        ],
        correctness:
            "In a tree, a farthest vertex from any start is an endpoint of a diameter. Walking from that endpoint to the other one and stopping after half the diameter reaches a point whose eccentricity is exactly half the diameter: every vertex is at distance at most half by the diameter's maximality, and one endpoint is exactly half away. Since no point can have smaller eccentricity than half the diameter, this midpoint is the absolute center.",
        complexityRationale:
            "Two depth-first traversals visit every vertex and edge once, and the final walk follows the diameter path, so the total is O(V). Distance maps and parents use O(V) space.",
        uses: [
            "Optimal placement of a facility on a road or pipeline network",
            "Minimizing the worst response time in a tree-shaped network",
            "Continuous-center benchmarks for location theory",
        ],
        references: [
            "Hakimi, Optimum locations of switching centers and the absolute centers and medians of a graph, 1964",
            "Daskin, Network and Discrete Location",
        ],
        workedExample:
            "On a path with edge lengths 1, 2, 1, the diameter is 4. Walking 2 from one end lands exactly on the vertex between the middle edges, so that vertex is the absolute center with radius 2.",
    },

    id: "tree-absolute-center",
    name: "Tree Absolute Center",
    category: "tree",
    complexity: { time: "O(V)", space: "O(V)" },
    defaultInput: { parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS, weights: DEFAULT_WEIGHTS },
    visualType: "tree",
    run,
    pseudocode: [
        "build the weighted adjacency from parent links and edge lengths",
        "find the farthest vertex A from an arbitrary start",
        "find the farthest vertex B from A; AB is a diameter",
        "highlight the diameter path from A to B",
        "walk half the diameter from A to locate the center point",
        "return the center point and its radius",
    ],
};

export default module;
