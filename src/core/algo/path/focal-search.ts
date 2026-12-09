/**
 * focal-search.ts – Focal Search (Bounded-Suboptimal A*)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Focal search is A* with two lists. OPEN is ordered by f = g + h as usual,
 * but the algorithm does not necessarily expand the minimum-f node. Instead:
 *
 *   1. Let f_min be the smallest f in OPEN.
 *   2. Build FOCAL = every node with f ≤ w · f_min, for a bound w ≥ 1.
 *   3. Expand the FOCAL node with the smallest g (ties broken by h).
 *
 * Every node in FOCAL is guaranteed to have f within a factor w of the best
 * possible f, so the returned solution costs at most w times the optimum.
 * With w = 1 the FOCAL set collapses to the minimum-f nodes and the search
 * behaves like A*; larger w trades optimality for fewer expansions. This is
 * the core of algorithms such as A*_ε and the bounded-suboptimal planners used
 * in robotics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) per full search with a heap, O(V²) here with scans
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The expanded node is YELLOW (comparing).
 *   - Nodes in FOCAL are BLUE (active).
 *   - Settled nodes are GREEN (sorted).
 *   - The final path is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires an admissible heuristic for the w-suboptimality guarantee.
 *   - w = 1 is A*; w = ∞ expands in pure g order (Dijkstra-like).
 *   - The FOCAL list is the key data structure: a subset ordered differently.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/**
 * The focal search generator.
 *
 * @param input `{ graph, heuristic, start, target, weight }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            graph?: Record<string, Array<[string, number]>>;
            heuristic?: Record<string, number>;
            start?: string;
            target?: string;
            weight?: number;
        } | null) ?? {};
    const graph: Record<string, Array<[string, number]>> = task.graph ?? {
        A: [
            ["B", 1],
            ["C", 4],
        ],
        B: [
            ["C", 1],
            ["D", 5],
        ],
        C: [
            ["D", 2],
            ["E", 6],
        ],
        D: [["E", 1]],
        E: [],
    };
    const heuristic: Record<string, number> = task.heuristic ?? {
        A: 3,
        B: 2,
        C: 1,
        D: 1,
        E: 0,
    };
    const start = task.start ?? "A";
    const target = task.target ?? "E";
    const weight = task.weight ?? 2;

    const vertices = Object.keys(graph);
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
    const edges: VisualEdge[] = Object.entries(graph).flatMap(([source, neighbors]) =>
        neighbors.map(([targetLabel, edgeWeight], index) => ({
            id: `edge-${source}-${targetLabel}-${index}`,
            sourceId: `node-${source}`,
            targetId: `node-${targetLabel}`,
            label: String(edgeWeight),
            state: "idle" as const,
            directed: true,
        })),
    );

    const h = (v: string): number => heuristic[v] ?? 0;
    const g = new Map<string, number>([[start, 0]]);
    const parent = new Map<string, string>();
    const open = new Set<string>([start]);
    const closed = new Set<string>();

    let step = 0;
    let expanded = 0;
    let found = false;
    let lastFMin = 0;
    let lastFocal: string[] = [];

    const frame = (
        description: string,
        line: number,
        current: string | null,
        activeEdge: [string, string] | null,
        pathEdges: Array<[string, string]>,
        extra: Record<string, number | string> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            if (current === node.label) {
                node.state = "comparing";
            } else if (pathEdges.some(([u, v]) => u === node.label || v === node.label) && found) {
                node.state = "path";
            } else if (closed.has(node.label)) {
                node.state = "sorted";
            } else if (open.has(node.label)) {
                node.state = "active";
            } else {
                node.state = "unvisited";
            }
        }
        for (const edge of edges) {
            const u = edge.sourceId.replace("node-", "");
            const v = edge.targetId.replace("node-", "");
            edge.state = pathEdges.some(([a, b]) => a === u && b === v)
                ? "path"
                : activeEdge && activeEdge[0] === u && activeEdge[1] === v
                  ? "comparing"
                  : "idle";
        }
        const currentStep = step;
        step += 1;
        return {
            stepNumber: currentStep,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                expanded,
                fMin: lastFMin,
                focalSize: lastFocal.length,
                cost: found ? (g.get(target) ?? -1) : -1,
                ...extra,
            },
        };
    };

    yield frame(
        `Focal search from ${start} to ${target} with bound w = ${weight}.`,
        0,
        null,
        null,
        [],
    );

    while (open.size > 0) {
        yield frame("Start a new iteration with OPEN non-empty.", 1, null, null, []);

        let fMin = Infinity;
        for (const v of open) {
            fMin = Math.min(fMin, (g.get(v) ?? Infinity) + h(v));
        }
        lastFMin = fMin;
        yield frame(`Minimum f in OPEN is ${fMin}.`, 2, null, null, []);

        const focal = [...open]
            .filter((v) => (g.get(v) ?? Infinity) + h(v) <= weight * fMin + 1e-9)
            .sort(
                (a, b) =>
                    (g.get(a) ?? 0) - (g.get(b) ?? 0) ||
                    h(a) - h(b) ||
                    a.localeCompare(b),
            );
        lastFocal = focal;
        yield frame(
            `FOCAL holds ${focal.length} node(s) with f ≤ ${weight}·${fMin}: ${focal.join(", ")}.`,
            3,
            null,
            null,
            [],
        );

        const chosen = focal[0];
        if (chosen === undefined) {
            break;
        }
        open.delete(chosen);
        yield frame(`Expand ${chosen} (smallest g inside FOCAL).`, 4, chosen, null, []);

        if (chosen === target) {
            found = true;
            closed.add(chosen);
            yield frame(
                `Target ${target} reached with cost ${g.get(target)}.`,
                5,
                chosen,
                null,
                [],
            );
            break;
        }

        closed.add(chosen);
        expanded += 1;
        for (const [neighbor, edgeWeight] of graph[chosen] ?? []) {
            const candidate = (g.get(chosen) ?? 0) + edgeWeight;
            if (candidate < (g.get(neighbor) ?? Infinity)) {
                g.set(neighbor, candidate);
                parent.set(neighbor, chosen);
                open.add(neighbor);
                yield frame(
                    `Relax ${chosen}→${neighbor} to g = ${candidate}.`,
                    6,
                    chosen,
                    [chosen, neighbor],
                    [],
                );
            }
        }
    }

    const path: string[] = [];
    const pathEdges: Array<[string, string]> = [];
    if (found) {
        let cursor: string | undefined = target;
        while (cursor !== undefined) {
            path.push(cursor);
            const prev = parent.get(cursor);
            if (prev !== undefined) {
                pathEdges.push([prev, cursor]);
            }
            cursor = prev;
        }
        path.reverse();
        pathEdges.reverse();
    }

    yield frame(
        found
            ? `Done: path ${path.join(" → ")} costs ${g.get(target)} (≤ ${weight}× the optimum).`
            : `Done: ${target} is unreachable from ${start}.`,
        7,
        null,
        null,
        pathEdges,
        { path: path.join("→"), pathCost: found ? (g.get(target) ?? -1) : -1 },
    );
}

/** The focal search module, registered with the engine. */
const module: AlgorithmModule = {
    id: "focal-search",
    name: "Focal Search",
    category: "shortest-path",
    complexity: { time: "O(V²)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: [
                ["B", 1],
                ["C", 4],
            ],
            B: [
                ["C", 1],
                ["D", 5],
            ],
            C: [
                ["D", 2],
                ["E", 6],
            ],
            D: [["E", 1]],
            E: [],
        },
        heuristic: { A: 3, B: 2, C: 1, D: 1, E: 0 },
        start: "A",
        target: "E",
        weight: 2,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "g[start] ← 0; OPEN ← {start}",
        "while OPEN is not empty",
        "  f_min ← min over OPEN of g[v] + h[v]",
        "  FOCAL ← { v in OPEN : g[v] + h[v] ≤ w · f_min }",
        "  pick v in FOCAL with the smallest g[v]",
        "  if v = target: stop",
        "  for each neighbor x of v: if g[v] + w(v,x) < g[x], relax and add x to OPEN",
        "done: report the path and its cost",
    ],
    education: {
        intuition:
            "A* is greedy about f, which can spend a lot of work resolving ties among nearly equal f values. Focal search keeps the same f ordering for the best bound, but inside a band of width w it prefers the node closest to the start (smallest g). That choice tends to drive toward the goal quickly while never straying more than a factor w from optimal.",
        invariants: [
            "g[v] is the cheapest known path cost to v.",
            "Every node in FOCAL has f within a factor w of f_min.",
            "With w = 1, FOCAL contains exactly the minimum-f nodes.",
        ],
        correctness:
            "Let C* be the optimal cost and let v be expanded when f_min is minimal. For an admissible h, every unexpanded optimal-path node has f ≤ C*. The chosen node has f ≤ w·f_min ≤ w·C*. When the target is chosen, g(target) = f(target) ≤ w·C*, so the solution is at most w times optimal. With w = 1 the argument is the usual A* optimality proof.",
        complexityRationale:
            "Each iteration scans OPEN to find f_min and then sorts the FOCAL subset, O(V log V) per expansion and O(V² log V) overall in this teaching implementation; a heap plus a nested heap gives O(E log V). The g, parent, OPEN, and FOCAL structures use O(V) space, with O(V + E) for the graph.",
        uses: [
            "Bounded-suboptimal robot and game path planning",
            "Anytime search where a quick feasible answer comes first",
            "Tuning the speed/quality trade-off with a single parameter w",
        ],
        references: [
            "Pearl and Kim, Foundations of heuristic search (1982)",
            "Pohl, The avoidance of (relative) catastrophe in heuristic path planning (1973)",
            "Likhachev, Gordon, and Thrun, ARA*: Anytime A* with provable bounds (2003)",
        ],
        workedExample:
            "From A with h(A)=3, OPEN starts as {A} and f_min = 3. With w = 2, FOCAL accepts f ≤ 6. After expanding A, B has f = 3 and C has f = 5, so both are focal but B has the smaller g and is expanded next. The search reaches E with cost 5, while the optimum is also 5.",
    },
};

export default module;
