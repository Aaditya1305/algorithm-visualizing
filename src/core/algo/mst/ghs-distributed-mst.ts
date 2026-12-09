/**
 * ghs-distributed-mst.ts – GHS Distributed Minimum Spanning Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gallager-Humblet-Spira algorithm builds a minimum spanning tree without
 * any vertex seeing the whole graph. Vertices start as level-0 fragments. A
 * fragment broadcasts a test message at its level and accepts crossing edges
 * that lead outside it; the fragment core then reports the minimum outgoing
 * edge (MOE). Two fragments connected by the lightest reported edge merge.
 * When the two fragments have equal level the merged fragment rises one
 * level, otherwise the lower-level fragment is absorbed into the higher one.
 * Each merge at least halves the fragment count, so O(log V) rounds suffice.
 *
 * This module simulates the message exchange with a shared global view: each
 * round scans the crossing edges, picks the globally lightest fragment MOE,
 * and records the merge decision that the distributed messages would produce.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log V) – O(log V) merge rounds, each scanning E edges
 *   Space: O(V + E)
 *   Messages: O(E + V log V) in the distributed model
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tree edges are GREEN (sorted).
 *   - The current minimum outgoing edge is YELLOW (comparing).
 *   - Other crossing edges are CYAN (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With consistent tie-breaking the globally lightest MOE is mutual.
 *   - Every accepted edge is a lightest edge across a fragment cut.
 *   - The fragment level never decreases and rises only on equal-level merges.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface GhsTask {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
}

/**
 * The GHS distributed MST generator.
 *
 * @param input `{ vertices, edges }` – an undirected weighted graph.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GhsTask | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 4],
        ["A", "C", 2],
        ["B", "C", 1],
        ["B", "D", 5],
        ["C", "D", 8],
        ["C", "E", 10],
        ["D", "E", 2],
        ["D", "F", 6],
        ["E", "F", 3],
    ];

    const indexOf = new Map(vertices.map((label, index) => [label, index]));
    const fragment: number[] = vertices.map((_, index) => index);
    const level = new Map<number, number>(vertices.map((_, index) => [index, 0]));
    const core = new Map<number, string>(vertices.map((label, index) => [index, label]));
    const chosen = new Set<number>();
    let rounds = 0;

    const edges: VisualEdge[] = edgeList.map(([a, b, weight], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: String(weight),
        state: "idle",
        directed: false,
    }));

    let step = 0;
    const snap = (
        message: string,
        line: number,
        moe: number | null,
        extra: Record<string, number | string> = {},
    ): VisualFrame => {
        const fragmentOf = new Map<number, number>();
        for (const rep of new Set(fragment)) {
            fragmentOf.set(rep, fragmentOf.size);
        }
        const entities: VisualEntity[] = vertices.map((label, index) => {
            const rep = fragment[index] ?? index;
            const group = fragmentOf.get(rep) ?? 0;
            return {
                id: `node-${label}`,
                type: "node" as const,
                label: `${label}:L${level.get(rep) ?? 0}`,
                value: group,
                state: (core.get(rep) === label ? "sorted" : "visited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    fragment: group,
                    level: level.get(rep) ?? 0,
                    core: core.get(rep) ?? label,
                },
            };
        });
        const frameEdges: VisualEdge[] = edges.map((edge, index) => {
            const [a, b] = edgeList[index] ?? [];
            const ia = a === undefined ? -1 : (indexOf.get(a) ?? -1);
            const ib = b === undefined ? -1 : (indexOf.get(b) ?? -1);
            const crossing = ia >= 0 && ib >= 0 && fragment[ia] !== fragment[ib];
            const state: EntityState = chosen.has(index)
                ? "sorted"
                : index === moe
                  ? "comparing"
                  : crossing
                    ? "highlight"
                    : "idle";
            return { ...edge, state };
        });
        const totalWeight = [...chosen].reduce(
            (sum, index) => sum + (edgeList[index]?.[2] ?? 0),
            0,
        );
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: frameEdges,
            description: message,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                rounds,
                fragments: new Set(fragment).size,
                chosen: chosen.size,
                totalWeight,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `GHS on ${vertices.length} vertices, ${edgeList.length} edges – every vertex begins as a level-0 fragment.`,
        0,
        null,
    );

    while (new Set(fragment).size > 1) {
        rounds += 1;

        yield snap(
            `Round ${rounds}: each fragment broadcasts test messages at its level.`,
            1,
            null,
        );

        // Collect the minimum outgoing edge of every fragment.
        const best = new Map<number, { edge: number; weight: number; other: number }>();
        let crossingCount = 0;
        for (let index = 0; index < edgeList.length; index += 1) {
            const [a, b, weight] = edgeList[index] ?? [];
            if (a === undefined || b === undefined || weight === undefined) {
                continue;
            }
            const ia = indexOf.get(a) ?? -1;
            const ib = indexOf.get(b) ?? -1;
            if (ia < 0 || ib < 0) {
                continue;
            }
            const fa = fragment[ia] ?? ia;
            const fb = fragment[ib] ?? ib;
            if (fa === fb) {
                continue;
            }
            crossingCount += 1;
            const currentA = best.get(fa);
            if (
                !currentA ||
                weight < currentA.weight ||
                (weight === currentA.weight && index < currentA.edge)
            ) {
                best.set(fa, { edge: index, weight, other: fb });
            }
            const currentB = best.get(fb);
            if (
                !currentB ||
                weight < currentB.weight ||
                (weight === currentB.weight && index < currentB.edge)
            ) {
                best.set(fb, { edge: index, weight, other: fa });
            }
        }

        yield snap(
            `Accepted ${crossingCount} crossing edge(s) for testing – only edges leaving the fragment are considered.`,
            2,
            null,
            { crossing: crossingCount },
        );

        if (best.size === 0) {
            break;
        }

        let selected: { fragment: number; edge: number; weight: number; other: number } | null =
            null;
        for (const [rep, entry] of best) {
            if (
                !selected ||
                entry.weight < selected.weight ||
                (entry.weight === selected.weight && entry.edge < selected.edge) ||
                (entry.weight === selected.weight &&
                    entry.edge === selected.edge &&
                    rep < selected.fragment)
            ) {
                selected = {
                    fragment: rep,
                    edge: entry.edge,
                    weight: entry.weight,
                    other: entry.other,
                };
            }
        }
        if (!selected) {
            break;
        }

        const [u, v, weight] = edgeList[selected.edge] ?? [];
        yield snap(
            `Fragment ${core.get(selected.fragment) ?? selected.fragment} reports MOE ${u}–${v} (weight ${weight}).`,
            3,
            selected.edge,
        );

        const fa = fragment[indexOf.get(u ?? "") ?? 0] ?? 0;
        const fb = fragment[indexOf.get(v ?? "") ?? 0] ?? 0;
        yield snap(`Connect fragments across ${u}–${v}; the edge joins the MST.`, 4, selected.edge);

        const la = level.get(fa) ?? 0;
        const lb = level.get(fb) ?? 0;
        let newLevel: number;
        let newCore: string;
        if (la === lb) {
            newLevel = la + 1;
            newCore = (u ?? "") < (v ?? "") ? (u ?? "") : (v ?? "");
        } else if (la < lb) {
            newLevel = lb;
            newCore = core.get(fb) ?? v ?? "";
        } else {
            newLevel = la;
            newCore = core.get(fa) ?? u ?? "";
        }

        const keep = Math.min(fa, fb);
        const drop = Math.max(fa, fb);
        for (let index = 0; index < fragment.length; index += 1) {
            if (fragment[index] === drop) {
                fragment[index] = keep;
            }
        }
        level.delete(drop);
        core.delete(drop);
        level.set(keep, newLevel);
        core.set(keep, newCore);
        chosen.add(selected.edge);

        yield snap(
            `Merge: levels ${la} and ${lb} become level ${newLevel} with core ${newCore}.`,
            5,
            selected.edge,
            { mergedLevel: newLevel },
        );
    }

    const totalWeight = [...chosen].reduce((sum, index) => sum + (edgeList[index]?.[2] ?? 0), 0);
    const fragments = new Set(fragment).size;
    yield snap(
        fragments === 1
            ? `Done: one fragment, ${chosen.size} tree edges, total weight ${totalWeight}.`
            : `Done: graph is disconnected – ${fragments} fragments, forest weight ${totalWeight}.`,
        6,
        null,
    );
}

/** The GHS distributed MST module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ghs-distributed-mst",
    name: "GHS Distributed MST",
    category: "mst",
    complexity: { time: "O(E log V)", space: "O(V + E)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B", 4],
            ["A", "C", 2],
            ["B", "C", 1],
            ["B", "D", 5],
            ["C", "D", 8],
            ["C", "E", 10],
            ["D", "E", 2],
            ["D", "F", 6],
            ["E", "F", 3],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "each vertex starts as a level-0 fragment with itself as core",
        "each fragment broadcasts test messages at its own level",
        "a crossing edge is accepted when it leaves the fragment",
        "each fragment reports its minimum outgoing edge to the core",
        "the lightest reported edge connects two fragments; connect them",
        "merge levels: equal levels rise by one, lower absorbs into higher",
        "done: one fragment remains and its edges form the MST",
    ],
    education: {
        intuition:
            "GHS runs Boruvka's idea as a conversation. Fragments shout their level, edges answer whether they leave the speaker, and each core gathers the cheapest reply. The two fragments sharing the globally cheapest reply merge, and the level bookkeeping keeps the number of messages logarithmic.",
        invariants: [
            "Each vertex belongs to exactly one fragment.",
            "A fragment's level never decreases, and its core is a single vertex.",
            "Every edge added is a minimum outgoing edge of one of the merged fragments.",
        ],
        correctness:
            "For any fragment, its minimum outgoing edge is a lightest edge across the cut defined by that fragment, so the cut property makes it safe to add to some MST. The globally lightest reported edge is mutual under consistent tie-breaking, so merging its two fragments is exactly the GHS connect step. Since each merge reduces the fragment count, the process ends with one fragment whose edges form an MST, or with a spanning forest when the graph is disconnected.",
        complexityRationale:
            "Levels rise only on equal-level merges and at least halve the fragment count per round of merges, so there are O(log V) levels. Each round scans O(E) edges, giving O(E log V) work in this simulation; the distributed message count is O(E + V log V).",
        uses: [
            "Spanning tree construction in networks without global knowledge",
            "Sensor and peer-to-peer network topology formation",
            "A teaching model for distributed algorithms and message complexity",
        ],
        references: [
            "Gallager, Humblet, and Spira, A Distributed Algorithm for Minimum-Weight Spanning Trees, TOPLAS 1983",
            "Boruvka, O jistem problemu minimalnim, 1926",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 23",
        ],
        workedExample:
            "In the sample graph, fragments {A}, {B}, {C} start at level 0. C's cheapest outgoing edge is B–C of weight 1, and B also reports it, so they merge at level 1. The new fragment later absorbs A through A–C of weight 2, and D–E of weight 2 joins the right side. E–F of weight 3 and B–D of weight 5 finish the tree, for total weight 13.",
    },
};

export default module;
