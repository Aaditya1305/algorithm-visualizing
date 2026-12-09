/**
 * snake-in-the-box.ts – Longest Induced Path in a Hypercube
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A snake in the box is an induced path in the d-dimensional hypercube Q_d:
 * a sequence of distinct vertices where consecutive vertices are adjacent and
 * no two nonconsecutive vertices are. This is the graph-theoretic snake-in-the-
 * box problem, a classic test case for search and coding theory.
 *
 * The module performs a depth-first search over induced paths. From the last
 * vertex it may extend to a neighbor w only if w is unvisited and has no
 * neighbor already on the path other than the last vertex. That single test
 * keeps the path induced. The cube is vertex-transitive, so searching from one
 * fixed start vertex is enough: any snake can be mapped onto one through an
 * automorphism.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the number of vertices; the d ≤ 4 default is small
 *   Space: O(2^d) for the cube plus the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current snake is ORANGE (visited).
 *   - Its last vertex is YELLOW (comparing).
 *   - The best snake found so far is GREEN (sorted) when not on the path.
 *   - Path edges are BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Known longest snakes have 2, 3, 4, and 7 vertices for d = 1, 2, 3, 4.
 *   - The snake-in-the-box code is the set of vertices of such a path.
 *   - Finding the exact maximum is hard as d grows.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { dimension?: number } | null) ?? {};
    const dimension = Math.max(1, Math.min(4, Math.floor(Number(task.dimension ?? 4)) || 4));
    const size = 1 << dimension;
    const labels = Array.from({ length: size }, (_, i) => String(i));
    const nodes = makeGraphNodes(labels);

    const adjacency: Record<string, string[]> = {};
    const neighborMasks = new Array<number>(size).fill(0);
    for (let v = 0; v < size; v += 1) {
        adjacency[String(v)] = [];
        for (let bit = 0; bit < dimension; bit += 1) {
            const w = v ^ (1 << bit);
            adjacency[String(v)]?.push(String(w));
            neighborMasks[v] = (neighborMasks[v] as number) | (1 << w);
        }
    }
    const edges = makeGraphEdges(adjacency);

    let step = 0;
    let best: number[] = [];
    let explored = 0;
    let pruned = 0;
    let extensionFrames = 0;
    let pruneFrames = 0;
    let backtrackFrames = 0;

    const snap = (
        description: string,
        line: number,
        path: number[],
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const onPath = new Set(path);
        const bestSet = new Set(best);
        const last = path[path.length - 1] ?? -1;
        const entities = nodes.map((node, i) => {
            let state = node.state;
            if (i === last) {
                state = "comparing";
            } else if (onPath.has(i)) {
                state = "visited";
            } else if (bestSet.has(i)) {
                state = "sorted";
            } else {
                state = "unvisited";
            }
            return { ...node, state };
        });
        const pathEdges = new Set<string>();
        for (let i = 0; i + 1 < path.length; i += 1) {
            const a = path[i] as number;
            const b = path[i + 1] as number;
            pathEdges.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
        }
        const visualEdges = edges.map((edge) => {
            const a = Number(edge.sourceId.replace("node-", ""));
            const b = Number(edge.targetId.replace("node-", ""));
            const key = `${Math.min(a, b)}-${Math.max(a, b)}`;
            return { ...edge, state: pathEdges.has(key) ? ("path" as const) : ("idle" as const) };
        });
        return {
            stepNumber: step++,
            entities,
            edges: visualEdges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                dimension,
                pathLength: path.length,
                bestLength: best.length,
                bestPath: best.map(String),
                explored,
                pruned,
                ...extra,
            },
        };
    };

    yield snap(`Build the ${dimension}-dimensional hypercube with ${size} vertices.`, 0, []);

    const search = function* (
        last: number,
        path: number[],
        inPath: number,
    ): Generator<VisualFrame, void, unknown> {
        explored += 1;
        if (path.length > best.length) {
            best = [...path];
            yield snap(`New best snake of ${best.length} vertices: ${best.join(" → ")}.`, 4, path);
        }

        const candidates: number[] = [];
        for (let bit = 0; bit < dimension; bit += 1) {
            const w = last ^ (1 << bit);
            if (inPath & (1 << w)) {
                continue;
            }
            if ((neighborMasks[w] as number) & inPath & ~(1 << last)) {
                pruned += 1;
                if (pruneFrames < 40) {
                    pruneFrames += 1;
                    yield snap(`Skip ${w}: it would create a chord to the path.`, 3, path, {
                        candidate: w,
                    });
                }
                continue;
            }
            candidates.push(w);
        }

        for (const w of candidates) {
            path.push(w);
            if (extensionFrames < 250) {
                extensionFrames += 1;
                yield snap(`Extend the snake with ${w}.`, 2, path);
            }
            yield* search(w, path, inPath | (1 << w));
            path.pop();
            if (backtrackFrames < 40) {
                backtrackFrames += 1;
                yield snap(`Backtrack from ${w} and try the next extension.`, 5, path);
            }
        }
    };

    yield snap("Start the depth-first search at vertex 0 (the cube is vertex-transitive).", 1, []);
    yield* search(0, [0], 1);
    yield snap(`Search complete after exploring ${explored} prefixes.`, 6, best, {
        bestLength: best.length,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A snake in the box is a path through the hypercube that never takes a shortcut: consecutive vertices are adjacent, but no chord connects two nonconsecutive vertices of the path. Growing one is a backtracking search. At each step only neighbors of the current endpoint are candidates, and a candidate is rejected if it touches any earlier path vertex. Keeping the best path seen so far turns the search into an exact maximum finder for small dimensions.",
        invariants: [
            "The current sequence is always an induced path.",
            "A candidate is added only when it is adjacent to the last vertex and to no other path vertex.",
            "The best path is never shortened; it is replaced only by a longer one.",
        ],
        correctness:
            "Every induced path can be produced by the search: remove its last vertex to get a shorter induced path, and the last vertex satisfies the extension test with respect to the remainder. Conversely the test guarantees that every sequence produced is induced. The DFS enumerates all extensions of every prefix, so it visits every induced path starting at the chosen start. Because the hypercube is vertex-transitive, an automorphism maps any longest snake to one starting at vertex 0, so restricting the start loses no optimality. Therefore the recorded maximum is the true longest induced path.",
        complexityRationale:
            "The number of induced paths can grow exponentially with the number of cube vertices, so the search is exponential in the worst case. The cube has 2^d vertices and d·2^(d-1) edges, and the recursion stack is at most 2^d deep, giving O(2^d) space.",
        uses: [
            "Constructing snake-in-the-box codes for error detection",
            "Benchmarking backtracking and branch-and-bound search",
            "Studying induced subgraphs of hypercubes",
            "Teaching chordless path enumeration",
        ],
        references: [
            "W. H. Kautz, Unit-distance error-checking codes, 1958",
            "A. J. van Zanten and D. A. B. I. de Vries, On the maximum length of a snake-in-the-box code, 1998",
            "S. Hood et al., New lower bounds for the snake-in-the-box problem, 2017",
        ],
        workedExample:
            "In Q3 (the cube), 0 → 1 → 3 → 2 is induced: each consecutive pair differs in one bit, and the only extra edges among these vertices would join 0–2 or 1–3, but 0 and 2 differ in two bits and so do 1 and 3. Adding a fifth vertex always creates a chord, so the longest snake in Q3 has 4 vertices.",
    },
    id: "snake-in-the-box",
    name: "Snake in the Box",
    category: "graph",
    complexity: { time: "O(2^(2^d)) worst case", space: "O(2^d)" },
    defaultInput: { dimension: 4 },
    visualType: "graph",
    run,
    pseudocode: [
        "build the d-dimensional hypercube Qd",
        "start a depth-first search from a fixed vertex",
        "extend the path to a neighbor that keeps it induced",
        "prune when a candidate would create a chord",
        "record the path whenever it is the longest so far",
        "backtrack and try the next extension",
        "done: report the longest induced path (snake)",
    ],
};

export default module;
