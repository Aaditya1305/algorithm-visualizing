/**
 * convex-cost-flow.ts – Minimum-Cost Flow with Convex Edge Costs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Classic min-cost flow charges a constant price per unit on each edge. Many
 * real costs are convex instead: the first unit is cheap and later units get
 * more expensive as an edge congests. Here edge e pays base_e · f² for f units,
 * so the marginal cost of the next unit is base_e · (2f + 1) and the marginal
 * saving of removing one unit is base_e · (2f − 1).
 *
 * Because the cost is convex, the cheapest augmenting path in the residual
 * graph with these marginal costs is optimal to push one more unit. Sending
 * one unit at a time and recomputing the marginals is exactly successive
 * shortest paths for a separable convex objective.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(F · V · E) for F units with Bellman-Ford per unit
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edge labels show flow/capacity.
 *   - The augmenting path is YELLOW (comparing) then CYAN (path).
 *   - Reverse residual arcs appear after the first unit is pushed.
 *   - Nodes carry their role as source or sink.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Marginal costs rise with flow, so the cheapest path is optimal greedily.
 *   - A backward arc has negative marginal cost: it refunds the last unit.
 *   - The result is the minimum cost among all flows of the sent value.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

interface Arc {
    from: string;
    to: string;
    cost: number;
    edge: number;
    forward: boolean;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            edges?: Array<[string, string, number, number]>;
            source?: string;
            sink?: string;
            amount?: number;
        } | null) ?? {};
    const edgeList: Array<[string, string, number, number]> = task.edges ?? [
        ["S", "A", 3, 1],
        ["S", "B", 2, 2],
        ["A", "B", 2, 1],
        ["A", "T", 2, 3],
        ["B", "T", 3, 1],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const amount = typeof task.amount === "number" ? Math.max(0, Math.trunc(task.amount)) : 4;

    const vertices = [
        ...new Set([source, sink, ...edgeList.flatMap(([u, v]) => [u, v])]),
    ];
    const nodes = makeFlowNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, capacity], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: `0/${capacity}`,
        state: "idle",
        directed: true,
    }));
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    const edgeById = new Map(edges.map((edge) => [edge.id, edge]));

    const flow: number[] = edgeList.map(() => 0);
    let sent = 0;
    let iterations = 0;
    let step = 0;
    let pathText = "";

    const totalCost = (): number =>
        edgeList.reduce((sum, [, , , base], index) => sum + base * (flow[index] ?? 0) ** 2, 0);

    const refresh = (): void => {
        edgeList.forEach(([, , capacity], index) => {
            const edge = edgeById.get(`edge-${index}`);
            if (edge) {
                edge.label = `${flow[index] ?? 0}/${capacity}`;
            }
        });
        for (const node of nodes) {
            node.label = node.label.replace(/:.*$/, "");
        }
    };

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const pathEdges = new Set(
            pathText
                .split(" ")
                .filter((token) => token.length > 0)
                .map((token) => Number(token)),
        );
        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const index of pathEdges) {
            const edge = edgeById.get(`edge-${index}`);
            if (edge) {
                edge.state = "comparing";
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
                sent,
                amount,
                totalCost: totalCost(),
                iterations,
                flows: [...flow],
                path: pathText,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    refresh();
    for (const [label, state] of [
        [source, "sorted"],
        [sink, "pivot"],
    ] as Array<[string, EntityState]>) {
        const node = nodeById.get(`node-${label}`);
        if (node) {
            node.state = state;
        }
    }
    yield render(`Convex-cost flow from ${source} to ${sink}: send ${amount} units at minimum cost.`, 0);

    while (sent < amount) {
        iterations += 1;
        const arcs: Arc[] = [];
        edgeList.forEach(([u, v, capacity, base], index) => {
            const current = flow[index] ?? 0;
            if (current < capacity) {
                arcs.push({ from: u, to: v, cost: base * (2 * current + 1), edge: index, forward: true });
            }
            if (current > 0) {
                arcs.push({ from: v, to: u, cost: -base * (2 * current - 1), edge: index, forward: false });
            }
        });

        if (iterations === 1) {
            const forward = arcs.filter((arc) => arc.forward);
            yield render(
                `Forward marginal costs of the next unit: ${forward
                    .map((arc) => `${arc.from}→${arc.to}:${arc.cost}`)
                    .join(", ")}.`,
                1,
            );
        }

        // Bellman-Ford on the residual marginal costs.
        const distance = new Map<string, number>(vertices.map((vertex) => [vertex, Infinity]));
        const predecessor = new Map<string, Arc>();
        distance.set(source, 0);
        for (let round = 0; round < vertices.length - 1; round += 1) {
            let changed = false;
            for (const arc of arcs) {
                const from = distance.get(arc.from) ?? Infinity;
                if (from + arc.cost < (distance.get(arc.to) ?? Infinity) - 1e-9) {
                    distance.set(arc.to, from + arc.cost);
                    predecessor.set(arc.to, arc);
                    changed = true;
                }
            }
            if (!changed) {
                break;
            }
        }

        if (!Number.isFinite(distance.get(sink) ?? Infinity)) {
            pathText = "";
            yield render(`No residual path remains – ${sent} of ${amount} units can be sent.`, 4);
            break;
        }

        // Reconstruct the cheapest path.
        const pathArcs: Arc[] = [];
        let cursor = sink;
        while (cursor !== source) {
            const arc = predecessor.get(cursor);
            if (!arc) {
                break;
            }
            pathArcs.push(arc);
            cursor = arc.from;
        }
        pathArcs.reverse();
        pathText = pathArcs.map((arc) => String(arc.edge)).join(" ");
        const pathCost = pathArcs.reduce((sum, arc) => sum + arc.cost, 0);

        yield render(
            `Cheapest residual path ${pathArcs.map((arc) => `${arc.from}→${arc.to}`).join(" → ")} has marginal cost ${pathCost}.`,
            3,
        );

        for (const arc of pathArcs) {
            flow[arc.edge] = (flow[arc.edge] ?? 0) + (arc.forward ? 1 : -1);
        }
        sent += 1;
        refresh();
        yield render(`Pushed one unit – ${sent}/${amount} units sent.`, 5);

        if (iterations === 1) {
            const backward = edgeList
                .map(([u, v, , base], index) => ({ u, v, base, index }))
                .filter(({ index }) => (flow[index] ?? 0) > 0)
                .map(({ u, v, base, index }) => `${v}→${u}:${-base * (2 * (flow[index] ?? 0) - 1)}`);
            yield render(
                `Backward arcs now exist with negative marginal cost: ${backward.join(", ") || "none"}.`,
                2,
            );
        }

        yield render(
            `Updated cost: ${edgeList
                .map(([, , , base], index) => `${base}·${flow[index] ?? 0}²`)
                .join(" + ")} = ${totalCost()}.`,
            6,
        );
        yield render(`Repeat while ${sent} < ${amount}.`, 7);
    }

    if (sent >= amount) {
        yield render(`Requested amount ${amount} reached – stop augmenting.`, 4);
    }
    yield render(
        `Done: sent ${sent} unit(s) at minimum convex cost ${totalCost()}.`,
        8,
        { feasible: sent >= amount },
    );
}

/** The Convex Cost Flow module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When an edge gets more expensive as it fills up, its cost curve is convex. The right way to send flow is then to look at the marginal price of the next unit on every edge, find the cheapest path with those prices, and push one unit. After each push the prices update, so the next unit takes the new congestion into account.",
        invariants: [
            "The current flow is a minimum-cost flow for its own value.",
            "The forward marginal cost is base·(2f+1) and the backward one is −base·(2f−1).",
            "Every augmenting path has nonnegative reduced cost under the current marginals.",
        ],
        correctness:
            "For a separable convex objective, a flow is optimal for its value exactly when the residual graph has no negative cycle. Successive shortest paths maintains that condition: augmenting along a shortest path preserves optimality, and convex marginals guarantee that pushing one unit at a time never overshoots the cheapest solution. When the requested value is reached or the sink is unreachable, no cheaper feasible flow exists.",
        complexityRationale:
            "Each of the F units runs one Bellman-Ford pass over V vertices and E arcs, O(V·E), for O(F·V·E) total. Storing the flow, distances, and predecessors uses O(V + E) space.",
        uses: [
            "Congestion-aware network routing and bandwidth pricing",
            "Power dispatch with increasing marginal generation cost",
            "Resource allocation where costs grow with load",
        ],
        references: [
            "R. K. Ahuja, T. L. Magnanti, and J. B. Orlin, Network Flows: Theory, Algorithms, and Applications, 1993",
            "J. B. Orlin, Minimum Convex Cost Flow, in Handbooks in Operations Research, 1989",
        ],
        workedExample:
            "On S-A (cap 2, base 1), A-T (cap 2, base 1), and S-T (cap 1, base 3), sending three units is cheapest as two units on S-A-T paying 4 + 4 and one unit on S-T paying 3, for a total of 11. A greedy single-unit path first takes S-A-T at marginal cost 2, and later units correctly avoid it as its marginal cost rises.",
    },
    id: "convex-cost-flow",
    name: "Convex Cost Flow",
    category: "flow",
    complexity: { time: "O(F·V·E)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["S", "A", 3, 1],
            ["S", "B", 2, 2],
            ["A", "B", 2, 1],
            ["A", "T", 2, 3],
            ["B", "T", 3, 1],
        ],
        source: "S",
        sink: "T",
        amount: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize zero flow on every edge",
        "for the current flow, give each forward unit marginal cost base·(2f+1)",
        "give each backward unit marginal cost −base·(2f−1)",
        "find the cheapest source-to-sink path in the residual graph",
        "if no path exists or the requested amount is reached, stop",
        "push one unit along the cheapest path",
        "update the flow and the total cost base·f² on each edge",
        "repeat while fewer than the requested units are sent",
        "done: minimum-cost flow for the requested value",
    ],
};

export default module;
