/**
 * binary-blocking-flow.ts – Binary Blocking Flow (Goldberg–Rao style)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Binary blocking flow is a scaling max-flow algorithm. Instead of treating
 * every residual edge as one unit of length (as Dinic's BFS does), it uses a
 * scale Δ and a *binary* length function:
 *
 *   ℓ(u→v) = 0 if residual(u→v) ≥ Δ
 *   ℓ(u→v) = 1 otherwise
 *
 * Edges that can still carry a lot of flow are "cheap"; nearly saturated ones
 * are "expensive". Shortest paths under these lengths are computed with a
 * 0-1 breadth-first search, and a blocking flow is pushed through the
 * admissible edges (those satisfying dist[v] = dist[u] + ℓ(u,v)). When the sink
 * becomes unreachable, Δ is halved and the process repeats; at Δ = 1 every
 * residual edge has length 0, so the last blocking flow is an ordinary
 * maximum flow.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E·V) per scale in this teaching implementation, O(log U) scales
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cheap (large residual) edges are GREEN (sorted) while lengths are built.
 *   - The blocking-flow edges carrying flow are BLUE (active).
 *   - Saturated original edges are CYAN (path) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The binary length function is the key idea that separates it from Dinic.
 *   - Scaling means early phases only look at the fat part of the network.
 *   - The final scale Δ = 1 makes the answer exact.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeFlowEdges, makeFlowNodes } from "./flow-util";

/**
 * The binary blocking flow generator.
 *
 * @param input `{ edges, vertices, source, sink }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            edges?: Array<[string, string, number]>;
            vertices?: string[];
            source?: string;
            sink?: string;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "C", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 8],
        ["S", "B", 4],
        ["A", "B", 3],
        ["A", "C", 5],
        ["B", "C", 4],
        ["B", "T", 2],
        ["C", "T", 6],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";

    const nodes = makeFlowNodes(vertices);
    const edges = makeFlowEdges(edgeList);

    const cap = new Map<string, number>();
    for (const [u, v, capacity] of edgeList) {
        cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) + capacity);
        if (!cap.has(`${v}→${u}`)) {
            cap.set(`${v}→${u}`, 0);
        }
    }

    const neighborMap = new Map<string, string[]>();
    for (const [u, v] of edgeList) {
        const outU = neighborMap.get(u) ?? [];
        outU.push(v);
        neighborMap.set(u, outU);
        const outV = neighborMap.get(v) ?? [];
        outV.push(u);
        neighborMap.set(v, outV);
    }

    const flow = new Map<string, number>();
    for (const [u, v] of edgeList) {
        flow.set(`${u}→${v}`, 0);
    }

    let step = 0;
    let totalFlow = 0;
    let phases = 0;

    let maxCapacity = 0;
    for (const [, , capacity] of edgeList) {
        maxCapacity = Math.max(maxCapacity, capacity);
    }
    let delta = 1;
    while (delta * 2 <= maxCapacity) {
        delta *= 2;
    }

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Binary blocking flow from ${source} to ${sink} – starting scale Δ = ${delta}.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { flow: 0, delta, phases: 0 },
    };
    step += 1;

    const refreshLabels = (): void => {
        edgeList.forEach(([u, v, capacity], index) => {
            const edge = edges[index];
            if (edge) {
                edge.label = `${flow.get(`${u}→${v}`) ?? 0}/${capacity}`;
            }
        });
    };

    const resetEdges = (): void => {
        for (const edge of edges) {
            edge.state = "idle";
        }
    };

    while (delta >= 1) {
        phases += 1;
        yield {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description: `Scale Δ = ${delta}: edges with residual at least Δ get binary length 0.`,
            codeLineNumber: 1,
            layout: "graph",
            meta: { flow: totalFlow, delta, phases },
        };
        step += 1;

        for (;;) {
            resetEdges();

            // Show the binary length classification.
            for (let i = 0; i < edgeList.length; i += 1) {
                const [u, v] = edgeList[i] ?? [];
                const edge = edges[i];
                if (!u || !v || !edge) {
                    continue;
                }
                if ((cap.get(`${u}→${v}`) ?? 0) >= delta) {
                    edge.state = "sorted";
                }
            }
            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `Binary lengths at Δ = ${delta}: cheap edges (residual ≥ Δ) shown in green.`,
                codeLineNumber: 2,
                layout: "graph",
                meta: { flow: totalFlow, delta, phases },
            };
            step += 1;

            // 0-1 BFS for shortest binary distances.
            const dist = new Map<string, number>();
            dist.set(source, 0);
            const deque: string[] = [source];
            while (deque.length > 0) {
                const u = deque.shift() as string;
                const du = dist.get(u) ?? 0;
                for (const v of neighborMap.get(u) ?? []) {
                    const residual = cap.get(`${u}→${v}`) ?? 0;
                    if (residual <= 0) {
                        continue;
                    }
                    const length = residual >= delta ? 0 : 1;
                    const candidate = du + length;
                    if (candidate < (dist.get(v) ?? Infinity)) {
                        dist.set(v, candidate);
                        if (length === 0) {
                            deque.unshift(v);
                        } else {
                            deque.push(v);
                        }
                    }
                }
            }

            for (const [v, d] of dist) {
                const node = nodes.find((n) => n.label === v || n.id === `node-${v}`);
                if (node) {
                    node.label = `${v}:${d}`;
                }
            }
            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `0-1 BFS distances from ${source}: sink distance is ${dist.get(sink) ?? "∞"}.`,
                codeLineNumber: 3,
                layout: "graph",
                meta: { flow: totalFlow, delta, phases },
            };
            step += 1;

            if (!dist.has(sink)) {
                yield {
                    stepNumber: step,
                    entities: nodes.map((n) => ({ ...n })),
                    edges: edges.map((e) => ({ ...e })),
                    description: `Sink unreachable at Δ = ${delta} – halving the scale.`,
                    codeLineNumber: 4,
                    layout: "graph",
                    meta: { flow: totalFlow, delta, phases },
                };
                step += 1;
                break;
            }

            // Blocking flow on admissible edges.
            const ptr = new Map<string, number>();
            const onPath = new Set<string>();
            const dfs = (u: string, limit: number): number => {
                if (u === sink) {
                    return limit;
                }
                onPath.add(u);
                const neighbors = neighborMap.get(u) ?? [];
                let pushed = 0;
                while (pushed < limit && (ptr.get(u) ?? 0) < neighbors.length) {
                    const index = ptr.get(u) ?? 0;
                    const v = neighbors[index] as string;
                    const residual = cap.get(`${u}→${v}`) ?? 0;
                    const length = residual >= delta ? 0 : 1;
                    const admissible =
                        residual > 0 &&
                        !onPath.has(v) &&
                        (dist.get(v) ?? Infinity) === (dist.get(u) ?? Infinity) + length;
                    if (admissible) {
                        const amount = dfs(v, Math.min(limit - pushed, residual));
                        if (amount > 0) {
                            cap.set(`${u}→${v}`, residual - amount);
                            cap.set(`${v}→${u}`, (cap.get(`${v}→${u}`) ?? 0) + amount);
                            if (flow.has(`${u}→${v}`)) {
                                flow.set(
                                    `${u}→${v}`,
                                    (flow.get(`${u}→${v}`) ?? 0) + amount,
                                );
                            }
                            if (flow.has(`${v}→${u}`)) {
                                flow.set(
                                    `${v}→${u}`,
                                    Math.max(0, (flow.get(`${v}→${u}`) ?? 0) - amount),
                                );
                            }
                            pushed += amount;
                            const edge = edges.find(
                                (e) =>
                                    e.sourceId === `node-${u}` && e.targetId === `node-${v}`,
                            );
                            if (edge) {
                                edge.state = "active";
                            }
                            refreshLabels();
                        } else {
                            ptr.set(u, index + 1);
                        }
                    } else {
                        ptr.set(u, index + 1);
                    }
                }
                onPath.delete(u);
                return pushed;
            };

            let pushedThisPhase = 0;
            for (;;) {
                const amount = dfs(source, Infinity);
                if (amount === 0) {
                    break;
                }
                pushedThisPhase += amount;
                totalFlow += amount;
                yield {
                    stepNumber: step,
                    entities: nodes.map((n) => ({ ...n })),
                    edges: edges.map((e) => ({ ...e })),
                    description: `Pushed ${amount} along admissible edges – total flow ${totalFlow}.`,
                    codeLineNumber: 5,
                    layout: "graph",
                    meta: { flow: totalFlow, delta, phases },
                };
                step += 1;
            }

            yield {
                stepNumber: step,
                entities: nodes.map((n) => ({ ...n })),
                edges: edges.map((e) => ({ ...e })),
                description: `Blocking flow complete at Δ = ${delta} (${pushedThisPhase} units) – recomputing lengths.`,
                codeLineNumber: 6,
                layout: "graph",
                meta: { flow: totalFlow, delta, phases },
            };
            step += 1;
        }

        delta = Math.floor(delta / 2);
    }

    // Color saturated original edges.
    for (let i = 0; i < edgeList.length; i += 1) {
        const [u, v, capacity] = edgeList[i] ?? [];
        if (!u || !v) {
            continue;
        }
        if ((flow.get(`${u}→${v}`) ?? 0) >= capacity) {
            const edge = edges[i];
            if (edge) {
                edge.state = "path";
            }
        }
    }
    nodes.forEach((node) => {
        node.state = "sorted";
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Maximum flow from ${source} to ${sink} is ${totalFlow} after ${phases} scale(s).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { flow: totalFlow, delta: 0, phases },
    };
}

/** The binary blocking flow module, registered with the engine. */
const module: AlgorithmModule = {
    id: "binary-blocking-flow",
    name: "Binary Blocking Flow",
    category: "flow",
    complexity: { time: "O(E·V·log U)", space: "O(V + E)" },
    defaultInput: {
        edges: [
            ["S", "A", 8],
            ["S", "B", 4],
            ["A", "B", 3],
            ["A", "C", 5],
            ["B", "C", 4],
            ["B", "T", 2],
            ["C", "T", 6],
        ],
        vertices: ["S", "A", "B", "C", "T"],
        source: "S",
        sink: "T",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize zero flow; Δ ← largest power of two ≤ max capacity",
        "while Δ ≥ 1: begin a new scaling phase",
        "binary length: ℓ(u→v) ← 0 if residual ≥ Δ, else 1",
        "compute shortest distances from s with 0-1 BFS",
        "if t is unreachable: Δ ← Δ/2 and continue",
        "push a blocking flow along admissible edges d[v] = d[u] + ℓ",
        "repeat blocking flow while an augmenting path exists at this Δ",
        "done: Δ = 1 exhausted the residual graph; flow is maximum",
    ],
    education: {
        intuition:
            "Binary blocking flow treats residual capacities as a length scale. At scale Δ an edge is cheap (length 0) when it still has at least Δ units of capacity and expensive (length 1) when it does not. Shortest paths under these binary lengths concentrate flow on the fat part of the network first; when no path remains the scale is halved, and at Δ = 1 the process is an ordinary max flow.",
        invariants: [
            "Every pushed unit respects residual capacities and flow conservation.",
            "A blocking flow leaves no admissible s→t path in the current length graph.",
            "Halving Δ never decreases the set of usable residual edges.",
        ],
        correctness:
            "Each blocking flow is a feasible flow, so the value only grows. When the sink is unreachable at a scale, halving Δ only makes more edges cheap; eventually Δ = 1 gives every residual edge length 0, so the final blocking flow exhausts the residual graph. No augmenting path then remains, and by max-flow min-cut the flow is maximum.",
        complexityRationale:
            "There are O(log U) scales for maximum capacity U. Each scale performs 0-1 BFS and blocking-flow searches over V vertices and E edges; this teaching implementation uses O(E·V) per scale, giving O(E·V·log U) overall. Residual capacities and flow values need O(V + E) space.",
        uses: [
            "High-throughput network flow where the capacity distribution is skewed",
            "Bipartite matching and image segmentation reductions",
            "A teaching bridge from Dinic to the Goldberg-Rao algorithm",
        ],
        references: [
            "Goldberg and Rao, Beyond the flow decomposition barrier (1998)",
            "Goldberg and Tarjan, A new approach to the maximum-flow problem (1988)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, max-flow chapter",
        ],
        workedExample:
            "On S-A 8, S-B 4, A-C 5, B-C 4, C-T 6 plus A-B 3 and B-T 2, the first scale is Δ = 8. Only S-A is cheap, so the search starts along the high-capacity trunk. After halving to 4, 2, and 1 more edges become cheap and the remaining routes through B and C fill in. The final flow is 8, limited by the sink in-capacity (B-T 2 plus C-T 6).",
    },
};

export default module;
