/**
 * rank-maximal-matching.ts - Rank-Maximal Matching.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each left vertex ranks the right vertices it finds acceptable. A matching is
 * rank-maximal when it contains as many rank-1 edges as possible, then as many
 * rank-2 edges as possible among those, and so on. The rank profile is
 * lexicographic, so it can be encoded as one number: a rank-r edge gets weight
 * base^(R-r) with base larger than the number of edges. Maximizing total weight
 * then maximizes the profile, and a weighted assignment solver (the Hungarian
 * method) finds that matching.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for the square assignment with n = max(|L|, |R|)
 *   Space: O(n^2) for the cost matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Edges are labeled with their rank; matched edges are GREEN (sorted).
 *   - Rows currently being augmented flash COMPARING; settled vertices VISITED.
 *   - The final frame reports the rank signature.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With base > number of edges, one rank-r edge outweighs all lower ranks.
 *   - Dummy zero-weight pairs let a vertex stay unmatched without penalty.
 *   - The maximum-weight matching has the lexicographically best profile.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Edge {
    u: string;
    v: string;
    rank: number;
}

interface RmInput {
    left?: string[];
    right?: string[];
    preferences?: Record<string, string[]>;
}

/**
 * Hungarian algorithm for a square minimum-cost assignment.
 * Returns row -> column.
 */
function hungarian(cost: number[][]): number[] {
    const n = cost.length;
    const u = new Array<number>(n + 1).fill(0);
    const v = new Array<number>(n + 1).fill(0);
    const p = new Array<number>(n + 1).fill(0);
    const way = new Array<number>(n + 1).fill(0);
    for (let row = 1; row <= n; row += 1) {
        p[0] = row;
        let column = 0;
        const minv = new Array<number>(n + 1).fill(Number.POSITIVE_INFINITY);
        const used = new Array<boolean>(n + 1).fill(false);
        do {
            used[column] = true;
            const currentRow = p[column] as number;
            let delta = Number.POSITIVE_INFINITY;
            let nextColumn = 0;
            for (let j = 1; j <= n; j += 1) {
                if (used[j]) continue;
                const reduced =
                    (cost[currentRow - 1]?.[j - 1] ?? 0) -
                    (u[currentRow] as number) -
                    (v[j] as number);
                if (reduced < (minv[j] as number)) {
                    minv[j] = reduced;
                    way[j] = column;
                }
                if ((minv[j] as number) < delta) {
                    delta = minv[j] as number;
                    nextColumn = j;
                }
            }
            for (let j = 0; j <= n; j += 1) {
                if (used[j]) {
                    u[p[j] as number] = (u[p[j] as number] as number) + delta;
                    v[j] = (v[j] as number) - delta;
                } else {
                    minv[j] = (minv[j] as number) - delta;
                }
            }
            column = nextColumn;
        } while ((p[column] as number) !== 0);
        do {
            const previous = way[column] as number;
            p[column] = p[previous];
            column = previous;
        } while (column !== 0);
    }
    const assignment = new Array<number>(n).fill(-1);
    for (let j = 1; j <= n; j += 1) {
        const row = (p[j] as number) - 1;
        if (row >= 0) assignment[row] = j - 1;
    }
    return assignment;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RmInput | null) ?? {};
    const left = task.left ?? ["a", "b", "c"];
    const right = task.right ?? ["x", "y", "z"];
    const preferences = task.preferences ?? {
        a: ["x", "y"],
        b: ["x", "z"],
        c: ["y", "z"],
    };

    const edges: Edge[] = [];
    for (const u of left) {
        const prefs = preferences[u] ?? [];
        prefs.forEach((v, position) => {
            if (right.includes(v)) edges.push({ u, v, rank: position + 1 });
        });
    }
    const rankOf = new Map(edges.map((edge) => [`${edge.u}|${edge.v}`, edge.rank]));
    const maxRank = edges.reduce((best, edge) => Math.max(best, edge.rank), 0);
    const base = left.length + right.length + 2;
    const weightOf = (rank: number): number => base ** (maxRank - rank);
    const size = Math.max(left.length, right.length, 1);

    const cost: number[][] = Array.from({ length: size }, (_, row) =>
        Array.from({ length: size }, (_, column) => {
            const u = left[row];
            const v = right[column];
            if (u === undefined || v === undefined) return 0;
            const rank = rankOf.get(`${u}|${v}`);
            return rank === undefined ? 0 : -weightOf(rank);
        }),
    );

    let step = 0;
    const assigned = new Map<string, string>();
    const computeAssigned = (assignment: number[], rows: number): Map<string, string> => {
        const result = new Map<string, string>();
        for (let row = 0; row < Math.min(rows, size); row += 1) {
            const column = assignment[row] as number;
            const u = left[row];
            const v = right[column];
            if (u !== undefined && v !== undefined && rankOf.has(`${u}|${v}`)) result.set(u, v);
        }
        return result;
    };

    const snap = (
        description: string,
        codeLineNumber: number,
        highlight: Set<string>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [...left, ...right].map((label) => {
            const isLeft = left.includes(label);
            const matched = isLeft ? assigned.has(label) : [...assigned.values()].includes(label);
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state: (matched ? "visited" : "unvisited") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { side: isLeft ? "left" : "right" },
            };
        });
        const visualEdges: VisualEdge[] = edges.map((edge) => {
            const matched = assigned.get(edge.u) === edge.v;
            const id = `${edge.u}|${edge.v}`;
            return {
                id: `edge-${edge.u}-${edge.v}`,
                sourceId: `node-${edge.u}`,
                targetId: `node-${edge.v}`,
                label: String(edge.rank),
                state: (matched
                    ? "sorted"
                    : highlight.has(id)
                      ? "comparing"
                      : "idle") as EntityState,
                directed: false,
            };
        });
        const counts = new Array<number>(maxRank).fill(0);
        for (const [u, v] of assigned) {
            const rank = rankOf.get(`${u}|${v}`);
            if (rank) counts[rank - 1] = (counts[rank - 1] ?? 0) + 1;
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                rank: counts.length,
                matchingSize: assigned.size,
                signature: counts.join(","),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        "Rank-maximal matching: left vertices rank the right vertices they accept.",
        0,
        new Set(),
        { edges: edges.length },
    );
    yield snap(
        `Assign weights base^(R-r) with base ${base}: rank 1 edges dominate every lower rank combined.`,
        1,
        new Set(),
        { base, maxRank },
    );
    yield snap(
        `Pad the ${left.length} by ${right.length} graph to a square ${size} by ${size} matrix with zero-weight dummy pairs.`,
        2,
        new Set(),
    );

    const assignment = hungarian(cost);
    for (let row = 1; row <= size; row += 1) {
        const partial = assignment.map((column, r) => (r < row ? column : -1));
        assigned.clear();
        for (const [u, v] of computeAssigned(partial, row)) assigned.set(u, v);
        const justRow = left[row - 1];
        const justColumn = assignment[row - 1] as number;
        const justVertex = right[justColumn];
        const highlight =
            justRow !== undefined &&
            justVertex !== undefined &&
            rankOf.has(`${justRow}|${justVertex}`)
                ? new Set([`${justRow}|${justVertex}`])
                : new Set<string>();
        yield snap(
            `Row ${row - 1}${justRow ? ` (${justRow})` : " (dummy)"}: search an augmenting path with potentials.`,
            3,
            highlight,
        );
        yield snap(
            `Flip the path: ${justRow && justVertex ? `${justRow} → ${justVertex}` : "dummy pair"}, keeping the assignment optimal for the rows so far.`,
            4,
            highlight,
        );
    }

    assigned.clear();
    for (const [u, v] of computeAssigned(assignment, size)) assigned.set(u, v);
    const pairs = [...assigned].map(([u, v]) => `${u}-${v}`).sort();
    const counts = new Array<number>(maxRank).fill(0);
    for (const [u, v] of assigned) {
        const rank = rankOf.get(`${u}|${v}`);
        if (rank) counts[rank - 1] = (counts[rank - 1] ?? 0) + 1;
    }
    yield snap(`Every row is processed, so the assignment has maximum total weight.`, 5, new Set());
    yield snap(
        `Done: rank-maximal matching ${pairs.join(", ") || "empty"} with signature (${counts.join(", ")}).`,
        6,
        new Set([...assigned].map(([u, v]) => `${u}|${v}`)),
        { pairs: pairs.join(","), final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Preference lists give every edge a rank. Rather than optimizing a single sum, a rank-maximal matching compares matchings by how many rank-1 edges they use, then rank-2, and so on. Encoding rank r as base^(R-r) with a base larger than the edge count turns that lexicographic comparison into ordinary maximum weight, which a weighted assignment solver can optimize.",
        invariants: [
            "One rank-r edge outweighs every combination of lower-rank edges.",
            "Dummy pairs have weight zero, so leaving a vertex unmatched is free.",
            "The Hungarian method keeps each partial assignment optimal for its rows.",
        ],
        correctness:
            "Any two matchings are compared by their rank counts in lexicographic order. With base greater than the total number of edges, the numeric weight difference of the first differing rank count dominates all later counts combined, so comparing weights is the same as comparing profiles lexicographically. Hungarian maximizes total weight over all assignments of the padded matrix, and dummy pairs contribute nothing, so its restriction to real edges is a rank-maximal matching.",
        complexityRationale:
            "The padded matrix is n by n with n = max(|L|, |R|). The Hungarian method runs O(n^3) time and stores O(n^2) costs; building the ranks takes O(E).",
        uses: [
            "Assigning students to schools or applicants to jobs with preferences",
            "Kidney exchange and matching markets with priority tiers",
            "Any setting that compares matchings lexicographically by edge quality",
        ],
        references: [
            "Irving, Kavitha, Mehlhorn, Michail, and Paluch, Rank-Maximal Matchings, SODA 2004",
            "Kuhn, The Hungarian Method for the Assignment Problem, 1955",
        ],
        workedExample:
            "Left a,b,c and right x,y,z with a: x,y; b: x,z; c: y,z. Matching a-x and c-y uses two rank-1 edges, then b-z adds one rank-2 edge, giving signature (2,1). Matching b-x and c-y also has two rank-1 edges but leaves a unmatched with no rank-2 option, so it is not rank-maximal.",
    },
    id: "rank-maximal-matching",
    name: "Rank-Maximal Matching",
    category: "flow",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: {
        left: ["a", "b", "c"],
        right: ["x", "y", "z"],
        preferences: {
            a: ["x", "y"],
            b: ["x", "z"],
            c: ["y", "z"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "rank every acceptable edge by preference order",
        "give a rank-r edge weight base^(R-r), so rank 1 dominates all lower ranks",
        "pad both sides to a square matrix with zero-weight dummy pairs",
        "for each row: search an augmenting path with potentials (Hungarian)",
        "update potentials and flip the path, keeping the assignment optimal",
        "when every row is processed, the assignment has maximum total weight",
        "done: maximum weight implies the lexicographically best rank counts",
    ],
};

export default module;
