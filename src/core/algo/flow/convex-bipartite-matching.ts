/**
 * convex-bipartite-matching.ts – Maximum Matching in a Convex Bipartite Graph
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bipartite graph is convex when the neighbors of every left vertex form a
 * contiguous interval of the right side (in some fixed order). That structure
 * makes maximum matching almost trivial: sweep the right vertices from left to
 * right, keep the unmatched left vertices whose interval already started in a
 * pool, throw away pooled vertices whose interval has already ended, and match
 * the current right vertex with the pooled vertex that ends soonest. This is
 * the earliest-deadline-first rule, and an exchange argument shows it is
 * optimal (Glover's algorithm, also called the greedy interval algorithm).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L log L + R log L) with a heap, O(L·R) with the scans used here
 *   Space: O(L + R + E) for the graph
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The right vertex being processed is YELLOW (comparing).
 *   - Pooled left vertices are BLUE (active).
 *   - The chosen match turns GREEN (sorted).
 *   - Matched edges are CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sweep never needs to reconsider a right vertex.
 *   - Expired pooled vertices can be discarded safely: no future right vertex
 *     lies inside their interval.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Interval = [string, number, number];

interface ConvexTask {
    left?: string[];
    right?: string[];
    intervals?: Interval[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConvexTask | null) ?? {};
    const left = task.left ?? ["A", "B", "C", "D", "E"];
    const right = task.right ?? ["1", "2", "3", "4", "5"];
    const intervals: Interval[] = task.intervals ?? [
        ["A", 0, 2],
        ["B", 0, 0],
        ["C", 1, 3],
        ["D", 0, 0],
        ["E", 3, 4],
    ];

    const nodes: VisualEntity[] = [
        ...left.map((label) => ({
            id: `L-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "left", label },
        })),
        ...right.map((label) => ({
            id: `R-${label}`,
            type: "node" as const,
            label,
            value: label,
            state: "unvisited" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { side: "right", label },
        })),
    ];

    const edges: VisualEdge[] = [];
    for (const [name, start, end] of intervals) {
        for (let j = start; j <= end && j < right.length; j += 1) {
            edges.push({
                id: `E-${name}-${j}`,
                sourceId: `L-${name}`,
                targetId: `R-${right[j]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const matchOfLeft = new Map<string, string>();
    const matchOfRight = new Map<string, string>();
    const matchedPairs: Array<[string, string]> = [];
    const pool: string[] = [];
    const ordered = [...intervals].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));

    let step = 0;
    let current: string | null = null;
    let active: string | null = null;

    const emit = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const label = String(node.metadata.label);
            const isLeft = node.metadata.side === "left";
            let state: EntityState = "unvisited";
            if (current === label) {
                state = "comparing";
            } else if (isLeft && matchOfLeft.has(label)) {
                state = "sorted";
            } else if (isLeft && pool.includes(label)) {
                state = "active";
            } else if (!isLeft && matchOfRight.has(label)) {
                state = "sorted";
            }
            node.state = state;
        }
        for (const edge of edges) {
            const u = edge.sourceId.replace("L-", "");
            const v = edge.targetId.replace("R-", "");
            if (matchOfLeft.get(u) === v) {
                edge.state = "path";
            } else if (current === u || active === v) {
                edge.state = "comparing";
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
                matchingSize: matchedPairs.length,
                matches: Object.fromEntries([...matchOfLeft].map(([k, v]) => [k, v])),
                pool: [...pool].join(","),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Convex bipartite graph with ${left.length} left and ${right.length} right vertices – sorted by interval start.`,
        0,
        { ordered: ordered.map(([name, s, e]) => `${name}:[${s},${e}]`).join(" ") },
    );

    let cursor = 0;
    for (let j = 0; j < right.length; j += 1) {
        active = right[j] ?? null;
        current = null;
        yield emit(`Sweep right vertex ${right[j]} (position ${j}).`, 1);

        while (cursor < ordered.length && (ordered[cursor]?.[1] ?? Infinity) <= j) {
            const [name, , end] = ordered[cursor] as Interval;
            cursor += 1;
            if (!matchOfLeft.has(name) && end >= j) {
                pool.push(name);
                yield emit(`Add ${name} to the pool – its interval starts at ${j}.`, 2, {
                    added: name,
                });
            }
        }

        const expired = pool.filter((name) => {
            const interval = intervals.find(([n]) => n === name);
            return (interval?.[2] ?? -1) < j;
        });
        for (const name of expired) {
            const index = pool.indexOf(name);
            if (index >= 0) {
                pool.splice(index, 1);
            }
            yield emit(`Discard ${name} – its interval ended before ${right[j]}.`, 3, {
                discarded: name,
            });
        }

        if (pool.length === 0) {
            yield emit(`No candidate for ${right[j]} – it stays unmatched.`, 5);
            continue;
        }

        pool.sort((a, b) => {
            const ea = intervals.find(([n]) => n === a)?.[2] ?? 0;
            const eb = intervals.find(([n]) => n === b)?.[2] ?? 0;
            return ea - eb || a.localeCompare(b);
        });
        const chosen = pool[0] as string;
        current = chosen;
        yield emit(
            `Choose ${chosen} for ${right[j]} – it has the smallest right endpoint ${intervals.find(([n]) => n === chosen)?.[2]}.`,
            4,
            { chosen },
        );

        pool.shift();
        matchOfLeft.set(chosen, right[j] as string);
        matchOfRight.set(right[j] as string, chosen);
        matchedPairs.push([chosen, right[j] as string]);
        yield emit(`Match ${chosen} ↔ ${right[j]}.`, 5, { matched: `${chosen}-${right[j]}` });
    }

    const unmatchedLeft = left.filter((name) => !matchOfLeft.has(name));
    const unmatchedRight = right.filter((name) => !matchOfRight.has(name));
    current = null;
    active = null;
    yield emit(
        `Done: maximum matching has ${matchedPairs.length} edge(s); unmatched left ${unmatchedLeft.join(",") || "-"}, unmatched right ${unmatchedRight.join(",") || "-"}.`,
        6,
        {
            unmatchedLeft: unmatchedLeft.join(","),
            unmatchedRight: unmatchedRight.join(","),
        },
    );
}

/** The Convex Bipartite Matching module, registered with the engine. */
const module: AlgorithmModule = {
    id: "convex-bipartite-matching",
    name: "Convex Bipartite Matching",
    category: "flow",
    complexity: { time: "O(L·R)", space: "O(L + R + E)" },
    defaultInput: {
        left: ["A", "B", "C", "D", "E"],
        right: ["1", "2", "3", "4", "5"],
        intervals: [
            ["A", 0, 2],
            ["B", 0, 0],
            ["C", 1, 3],
            ["D", 0, 0],
            ["E", 3, 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "sort the left vertices by the left endpoint of their interval",
        "for each right vertex j from 1 to m",
        "  add every unmatched left vertex whose interval starts at j to a pool",
        "  discard pooled vertices whose interval ends before j",
        "  if the pool is nonempty: take the vertex with the smallest right endpoint",
        "  match it with j and remove it from the pool",
        "done: the matching is maximum for a convex bipartite graph",
    ],
    education: {
        intuition:
            "When each left vertex accepts a contiguous block of right vertices, the problem looks like scheduling unit jobs with release times and deadlines: each right vertex is a time slot, each left vertex is a job that may run only in its window. Matching the available job that ends soonest is the classic earliest-deadline-first choice, and it never hurts to take a slot whenever some job can use it.",
        invariants: [
            "Pooled vertices are unmatched and their interval contains the current right vertex.",
            "Every matched left vertex has been removed from the pool.",
            "Discarded vertices can no longer be matched by any future right vertex.",
        ],
        correctness:
            "Suppose the greedy matches right vertex j to x while an optimal matching M leaves j matched to y or unmatched, with x matched later to j' > j in M. Since x's interval ends at or before y's, swapping x into j and freeing y (or j) never breaks M, so there is an optimal matching agreeing with the greedy on every processed right vertex. Induction over j proves the final size is optimal.",
        complexityRationale:
            "Sorting the intervals costs O(L log L). The sweep adds and removes each left vertex once; with a heap the pool operations cost O(log L) each, for O(R log L) total. The teaching version scans the pool instead, giving O(L·R). The graph itself needs O(L + R + E) space.",
        uses: [
            "Scheduling unit-length jobs with release times and deadlines",
            "Assigning tasks to consecutive machine windows",
            "Interval-constrained resource allocation",
        ],
        references: [
            "Glover, Maximum matching in a convex bipartite graph (1967)",
            "Lipski and Preparata, Efficient algorithms for finding maximum matchings in convex bipartite graphs (1981)",
            "CLRS, Introduction to Algorithms, Chapter 26 (matching background)",
        ],
        workedExample:
            "Intervals A:[1,3], B:[1,1], C:[2,4], D:[1,1], E:[4,5] over slots 1..5. At slot 1 the pool is {A,B,D}; B and D both end at 1, so B is matched. At slot 2, D has expired and is discarded; A ends at 3 and beats C's 4, so A is matched. Slot 3 takes C, slot 4 takes E, and the matching of size 4 is optimal because B and D compete for the only slot 1.",
    },
};

export default module;
