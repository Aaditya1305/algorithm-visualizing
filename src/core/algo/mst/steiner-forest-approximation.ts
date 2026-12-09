/**
 * steiner-forest-approximation.ts – Primal-Dual Steiner Forest (2-approximation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an undirected weighted graph and a set of terminal pairs (demands),
 * the Steiner forest is the cheapest set of edges that connects each pair.
 * This is the Goemans–Williamson primal-dual algorithm: each component that
 * still contains an endpoint of an unsatisfied demand grows a "moat" at unit
 * speed. When the moats of two components meet across an edge, that edge is
 * tight (its dual constraint is satisfied), so it is bought and the
 * components merge. Afterwards the bought edges are pruned in reverse order,
 * removing any edge that is no longer needed. The result costs at most twice
 * the optimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E² log V) in this teaching version with linear scans
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Active components are BLUE (active), satisfied terminals GREEN (sorted).
 *   - A tight edge being bought is YELLOW (comparing).
 *   - Kept forest edges are CYAN (path), pruned edges RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The dual moats always satisfy r[u] + r[v] ≤ w(u,v) for every edge.
 *   - Every demand pair is connected by the kept edges.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type WeightedEdge = [string, string, number];
type Demand = [string, string];

interface ForestTask {
    vertices?: string[];
    edges?: WeightedEdge[];
    demands?: Demand[];
}

const EPS = 1e-9;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ForestTask | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const edgeList: WeightedEdge[] = task.edges ?? [
        ["A", "B", 1],
        ["B", "C", 1],
        ["C", "D", 1],
        ["B", "D", 1],
        ["D", "E", 1],
        ["A", "D", 4],
    ];
    const demands: Demand[] = task.demands ?? [
        ["A", "C"],
        ["B", "E"],
    ];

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
    const edges: VisualEdge[] = edgeList.map(([u, v, w], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(w),
        state: "idle",
        directed: false,
    }));

    const parent = new Map<string, string>(vertices.map((v) => [v, v]));
    const find = (x: string): string => {
        let root = x;
        while (parent.get(root) !== root) {
            root = parent.get(root) as string;
        }
        return root;
    };
    const union = (a: string, b: string): string => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) {
            return ra;
        }
        // Deterministic: the lexicographically smaller root wins.
        const winner = ra < rb ? ra : rb;
        const loser = winner === ra ? rb : ra;
        parent.set(loser, winner);
        return winner;
    };

    const radius = new Map<string, number>(vertices.map((v) => [v, 0]));
    const bought: number[] = [];
    const boughtStates = new Map<number, EntityState>();

    const demandSatisfied = (pair: Demand): boolean => find(pair[0]) === find(pair[1]);
    const allSatisfied = (): boolean => demands.every(demandSatisfied);

    const isActive = (root: string): boolean =>
        demands.some((pair) => !demandSatisfied(pair) && (find(pair[0]) === root || find(pair[1]) === root));

    let step = 0;
    let currentEdge: number | null = null;
    let currentRoot: string | null = null;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const roots = new Set(vertices.map(find));
        for (const node of nodes) {
            const label = String(node.metadata.label);
            const root = find(label);
            let state: EntityState = "unvisited";
            if (currentRoot !== null && root === currentRoot) {
                state = "comparing";
            } else if (isActive(root)) {
                state = "active";
            } else if (demands.some((pair) => find(pair[0]) === root && find(pair[1]) === root)) {
                state = "sorted";
            }
            node.state = state;
        }
        for (let i = 0; i < edges.length; i += 1) {
            const edge = edges[i];
            if (!edge) {
                continue;
            }
            if (i === currentEdge) {
                edge.state = "comparing";
            } else if (boughtStates.has(i)) {
                edge.state = boughtStates.get(i) ?? "path";
            } else {
                edge.state = "idle";
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                components: roots.size,
                bought: bought.length,
                moats: Object.fromEntries([...radius].filter(([name]) => parent.get(name) === name)),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Steiner forest for ${demands.length} demand(s) on ${vertices.length} vertices – every terminal starts active.`,
        0,
        { demands: demands.map(([a, b]) => `${a}-${b}`).join(",") },
    );

    let guard = 0;
    while (!allSatisfied() && guard < edgeList.length * vertices.length + 16) {
        guard += 1;
        yield emit("Loop: some demand is still unsatisfied.", 1);

        // Find the next time an edge can become tight.
        let delta = Infinity;
        for (const [u, v, w] of edgeList) {
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                continue;
            }
            const rate = (isActive(ru) ? 1 : 0) + (isActive(rv) ? 1 : 0);
            if (rate === 0) {
                continue;
            }
            const gap = w - (radius.get(ru) ?? 0) - (radius.get(rv) ?? 0);
            if (gap <= EPS) {
                delta = 0;
                break;
            }
            delta = Math.min(delta, gap / rate);
        }

        if (!Number.isFinite(delta)) {
            yield emit("No active moat can reach another component – stop growing.", 1);
            break;
        }

        yield emit(
            `Next event in Δ = ${Number(delta.toFixed(4))} time units – the closest moats are about to meet.`,
            2,
            { delta },
        );

        const activeRoots = new Set(vertices.map(find).filter(isActive));
        for (const root of activeRoots) {
            radius.set(root, (radius.get(root) ?? 0) + delta);
        }
        yield emit(
            `Grow ${activeRoots.size} active moat(s) by ${Number(delta.toFixed(4))}.`,
            3,
            { grown: activeRoots.size },
        );

        // Buy every edge that is tight now.
        for (let i = 0; i < edgeList.length; i += 1) {
            const edge = edgeList[i] as WeightedEdge;
            const [u, v, w] = edge;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                continue;
            }
            if ((radius.get(ru) ?? 0) + (radius.get(rv) ?? 0) < w - EPS) {
                continue;
            }
            currentEdge = i;
            bought.push(i);
            boughtStates.set(i, "path");
            yield emit(
                `Edge ${u}–${v} (weight ${w}) is tight: r[u] + r[v] = ${radius.get(ru)} + ${radius.get(rv)} ≥ ${w}. Buy it.`,
                4,
                { tightEdge: i },
            );

            const merged = union(u, v);
            const mergedRadius = (radius.get(ru) ?? 0) + (radius.get(rv) ?? 0);
            radius.set(merged, mergedRadius);
            for (const root of [ru, rv]) {
                if (root !== merged) {
                    radius.delete(root);
                }
            }
            currentRoot = merged;
            const justSatisfied = demands.filter(([a, b]) => find(a) === find(b));
            yield emit(
                `Merge ${ru} and ${rv} into ${merged} with moat ${mergedRadius}; satisfied demands: ${justSatisfied.map(([a, b]) => `${a}-${b}`).join(",") || "none"}.`,
                5,
                { merged, moat: mergedRadius, satisfied: justSatisfied.length },
            );
            currentEdge = null;
            currentRoot = null;
        }
    }

    // Prune in reverse purchase order.
    let kept = [...bought];
    for (let i = bought.length - 1; i >= 0; i -= 1) {
        const candidate = bought[i] as number;
        const trial = kept.filter((index) => index !== candidate);
        const trialParent = new Map<string, string>(vertices.map((v) => [v, v]));
        const trialFind = (x: string): string => {
            let root = x;
            while (trialParent.get(root) !== root) {
                root = trialParent.get(root) as string;
            }
            return root;
        };
        for (const index of trial) {
            const [u, v] = edgeList[index] as WeightedEdge;
            const ru = trialFind(u);
            const rv = trialFind(v);
            if (ru !== rv) {
                trialParent.set(ru, rv);
            }
        }
        const stillConnected = demands.every(([a, b]) => trialFind(a) === trialFind(b));
        if (stillConnected) {
            kept = trial;
            boughtStates.set(candidate, "error");
            yield emit(`Prune edge ${candidate} – every demand stays connected without it.`, 6, {
                pruned: candidate,
            });
        } else {
            boughtStates.set(candidate, "path");
            yield emit(`Keep edge ${candidate} – removing it would separate a demand pair.`, 6, {
                kept: candidate,
            });
        }
    }

    const cost = kept.reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
    currentEdge = null;
    currentRoot = null;
    yield emit(`Done: Steiner forest with ${kept.length} edge(s), total cost ${cost}.`, 7, {
        forestCost: cost,
        keptEdges: kept.join(","),
    });
}

/** The Steiner Forest module, registered with the engine. */
const module: AlgorithmModule = {
    id: "steiner-forest-approximation",
    name: "Steiner Forest (Primal-Dual)",
    category: "mst",
    complexity: { time: "O(E² log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        edges: [
            ["A", "B", 1],
            ["B", "C", 1],
            ["C", "D", 1],
            ["B", "D", 1],
            ["D", "E", 1],
            ["A", "D", 4],
        ],
        demands: [
            ["A", "C"],
            ["B", "E"],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize one component per vertex with moat 0; mark terminals of unsatisfied demands active",
        "while some demand is unsatisfied and an edge can connect active components",
        "  advance time to the next tight edge: Δ = (w − r[u] − r[v]) / rate",
        "  grow every active moat by Δ",
        "  for each tight edge u–v: buy it and merge the two components",
        "  set the merged moat to r[u] + r[v] and update which demands are satisfied",
        "prune purchased edges in reverse order when their removal keeps every demand connected",
        "done: the remaining edges form a 2-approximate Steiner forest",
    ],
    education: {
        intuition:
            "Think of each group of terminals that still needs connecting as a region growing a circular moat. When two moats touch across an edge, that edge is affordable given the dual prices accumulated so far, so we buy it and merge the regions. Pruning at the end removes edges that were bought only because several regions met at once but are not needed for connectivity.",
        invariants: [
            "For every edge, r[u] + r[v] ≤ w(u, v): the moats never overlap along an edge.",
            "Each component's moat is the sum of the dual variables of the terminal sets it contains.",
            "Every component containing an endpoint of an unsatisfied demand grows.",
        ],
        correctness:
            "The moats form a feasible dual solution: every edge is paid for at most once and each demand is separated until it is connected, so the dual objective is a lower bound on the optimum. The primal edges bought are exactly those whose dual constraint became tight, and the standard primal-dual argument bounds their cost by twice the dual value: each edge is charged once while both endpoint moats grow, and each moat growth is charged at most twice. Pruning cannot increase the cost and keeps feasibility, so the result is a feasible forest of cost at most 2·OPT.",
        complexityRationale:
            "Each event either merges two components or stops growth; there are at most V − 1 merges. Finding the next event scans E edges, so the growth phase is O(VE). Pruning tests each bought edge with a DSU rebuild, O(E·(V + E)). The teaching implementation therefore runs in O(E² log V) time and O(V + E) space.",
        uses: [
            "Designing shared network links for multiple client pairs",
            "Clustering with must-link constraints",
            "Approximate solutions to Steiner tree when demands share edges",
        ],
        references: [
            "Goemans and Williamson, A general approximation technique for constrained forest problems (1995)",
            "Agrawal, Klein, and Ravi, When trees collide (1995)",
            "Vazirani, Approximation Algorithms, Chapter 22",
        ],
        workedExample:
            "Edges A-B, B-C, C-D, B-D, D-E all weight 1 and A-D weight 4, with demands A-C and B-E. Moats grow from A, C, B, E. A and B meet first and buy A-B; the merged moat then reaches C through B-C and E through D. Pruning keeps A-B, B-C, B-D, and D-E for cost 4, which is optimal.",
    },
};

export default module;
