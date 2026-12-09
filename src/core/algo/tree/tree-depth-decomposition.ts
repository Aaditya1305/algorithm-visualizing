/**
 * tree-depth-decomposition.ts - Tree-Depth and Vertex Ranking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The tree-depth of a graph is the minimum height of a rooted forest whose
 * closure contains the graph. For a tree it is computed exactly by choosing a
 * top separator v, recursing on each component of T - v, and taking
 * 1 + the largest component depth. Choosing the best v at every subset gives
 * the tree-depth, and the chosen separators form a vertex ranking: every path
 * between two equal-ranked vertices passes through a higher-ranked one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^n) over subset states with memoization
 *   Space: O(2^n) for the memo and the recorded separators
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The candidate separator is YELLOW (comparing).
 *   - Vertices in the resulting components are ORANGE (visited).
 *   - The final ranking colors each vertex by its rank, highest rank GREEN.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

type Task = { parentMap?: Record<string, string | null>; ids?: string[] };

const DEFAULT_PARENTS: Record<string, string | null> = {
    A: null,
    B: "A",
    C: "B",
    D: "B",
    E: "C",
    F: "D",
    G: "F",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const rawParentMap = task.parentMap ?? DEFAULT_PARENTS;
    const ids = task.ids ?? Object.keys(rawParentMap);
    const parentMap = new Map<string, string | null>();
    const known = new Set(ids);
    for (const id of ids) {
        const parent = rawParentMap[id] ?? null;
        parentMap.set(id, parent !== null && known.has(parent) ? parent : null);
    }

    const n = ids.length;
    const indexOf = new Map(ids.map((id, index) => [id, index]));
    const adjacency: number[][] = Array.from({ length: n }, () => []);
    for (const [child, parent] of parentMap) {
        if (parent === null) continue;
        const ci = indexOf.get(child);
        const pi = indexOf.get(parent);
        if (ci === undefined || pi === undefined) continue;
        adjacency[ci]!.push(pi);
        adjacency[pi]!.push(ci);
    }
    for (const list of adjacency) list.sort((a, b) => a - b);

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);

    let step = 0;
    const snapshot = (
        states: Map<string, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        for (const node of nodes) node.state = states.get(node.id) ?? "unvisited";
        return {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "tree",
            meta: {
                nodeCount: n,
                ...extra,
            },
        };
    };

    yield snapshot(new Map(), "Tree-depth and vertex ranking on a rooted tree.", 0);
    step += 1;

    yield snapshot(new Map(), "The empty subtree has depth zero.", 1);
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "An empty tree has tree-depth 0.",
            codeLineNumber: 6,
            layout: "tree",
            meta: { treeDepth: 0, ranking: [], order: [] },
        };
        return;
    }

    const full = (1 << n) - 1;
    const memo = new Map<number, number>();
    const choice = new Map<number, number>();

    const components = (mask: number): number[] => {
        const result: number[] = [];
        let left = mask;
        while (left !== 0) {
            const startBit = left & -left;
            const start = 31 - Math.clz32(startBit);
            left &= ~startBit;
            let component = 0;
            const stack: number[] = [start];
            while (stack.length > 0) {
                const vertex = stack.pop() ?? 0;
                component |= 1 << vertex;
                let neighbors = 0;
                for (const neighbor of adjacency[vertex] ?? []) {
                    if ((left & (1 << neighbor)) !== 0) neighbors |= 1 << neighbor;
                }
                while (neighbors !== 0) {
                    const bit = neighbors & -neighbors;
                    const next = 31 - Math.clz32(bit);
                    left &= ~bit;
                    stack.push(next);
                    neighbors &= neighbors - 1;
                }
            }
            result.push(component);
        }
        return result;
    };

    const depthOf = (mask: number): number => {
        if (mask === 0) return 0;
        const cached = memo.get(mask);
        if (cached !== undefined) return cached;
        let best = Number.POSITIVE_INFINITY;
        let bestVertex = -1;
        let bits = mask;
        while (bits !== 0) {
            const bit = bits & -bits;
            const vertex = 31 - Math.clz32(bit);
            bits &= bits - 1;
            let worst = 0;
            for (const component of components(mask & ~bit)) {
                worst = Math.max(worst, depthOf(component));
            }
            if (1 + worst < best) {
                best = 1 + worst;
                bestVertex = vertex;
            }
        }
        memo.set(mask, best);
        choice.set(mask, bestVertex);
        return best;
    };

    let bestDepth = Number.POSITIVE_INFINITY;
    let bestVertex = -1;
    for (let vertex = 0; vertex < n; vertex += 1) {
        const bit = 1 << vertex;
        const parts = components(full & ~bit);
        yield snapshot(
            new Map([[`node-${ids[vertex] ?? ""}`, "comparing"]]),
            `Try ${ids[vertex] ?? ""} as the top separator.`,
            2,
            { separator: ids[vertex] ?? "" },
        );
        step += 1;

        const partStates = new Map<string, EntityState>();
        for (const part of parts) {
            for (let index = 0; index < n; index += 1) {
                if ((part & (1 << index)) !== 0) {
                    partStates.set(`node-${ids[index] ?? ""}`, "visited");
                }
            }
        }
        yield snapshot(
            partStates,
            `Removing it leaves ${parts.length} component(s) of sizes [${parts
                .map((part) => countBits(part))
                .join(", ")}].`,
            3,
            { componentCount: parts.length },
        );
        step += 1;

        let worst = 0;
        for (const part of parts) worst = Math.max(worst, depthOf(part));
        const value = 1 + worst;
        yield snapshot(
            new Map([[`node-${ids[vertex] ?? ""}`, "comparing"]]),
            `Depth using ${ids[vertex] ?? ""} is 1 + ${worst} = ${value}.`,
            4,
            { candidateDepth: value },
        );
        step += 1;

        if (value < bestDepth) {
            bestDepth = value;
            bestVertex = vertex;
            yield snapshot(
                new Map([[`node-${ids[vertex] ?? ""}`, "sorted"]]),
                `New best tree-depth ${bestDepth}.`,
                5,
                { treeDepth: bestDepth },
            );
            step += 1;
        }
    }
    memo.set(full, bestDepth);
    choice.set(full, bestVertex);

    const ranking = new Map<string, number>();
    const assign = (mask: number, level: number): void => {
        if (mask === 0) return;
        let vertex = choice.get(mask);
        if (vertex === undefined || vertex < 0) {
            vertex = 31 - Math.clz32(mask & -mask);
            memo.set(mask, level);
            choice.set(mask, vertex);
        }
        ranking.set(ids[vertex] ?? "", level);
        const rest = mask ^ (1 << vertex);
        for (const component of components(rest)) {
            assign(component, memo.get(component) ?? 0);
        }
    };
    assign(full, bestDepth);

    const order = [...ids].sort(
        (a, b) => (ranking.get(b) ?? 0) - (ranking.get(a) ?? 0) || a.localeCompare(b),
    );
    const finalStates = new Map<string, EntityState>();
    for (const id of ids) {
        finalStates.set(
            `node-${id}`,
            (ranking.get(id) ?? 0) === bestDepth ? "sorted" : "visited",
        );
    }
    yield snapshot(
        finalStates,
        `Done: tree-depth ${bestDepth} with ranking [${ids.map((id) => `${id}:${ranking.get(id) ?? 0}`).join(", ")}].`,
        6,
        {
            treeDepth: bestDepth,
            ranking: ids.map((id) => `${id}:${ranking.get(id) ?? 0}`),
            order,
        },
    );
}

/** Number of set bits in a small mask. */
function countBits(mask: number): number {
    let value = mask;
    let count = 0;
    while (value !== 0) {
        value &= value - 1;
        count += 1;
    }
    return count;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Separate the tree at a vertex, solve each resulting component, and stack the answers. The best vertex to remove is the one whose largest component is smallest, because the depth is one plus that largest component depth. Repeating the choice inside every component builds a ranking.",
        invariants: [
            "Every component after removing a separator is strictly smaller than the current subset.",
            "The rank assigned to a separator exceeds every rank in its components.",
            "Any path between equal-ranked vertices passes through a higher-ranked separator.",
        ],
        correctness:
            "The recurrence matches the definition of tree-depth: a rooted forest of height h either is empty or has a root whose removal leaves forests of height at most h-1. Minimizing over the root gives the exact value, and memoization only reuses already-solved subsets. The ranking construction assigns each separator a rank above its components, so the unique-maximum path property holds.",
        complexityRationale:
            "There are at most 2^n subsets, and each state tries n separators while scanning the edges once, giving O(3^n) in the simple implementation. The memo and choice tables use O(2^n) space.",
        uses: [
            "Bounding the complexity of dynamic programs on sparse graphs",
            "Designing elimination orderings for sparse linear systems",
            "Measuring the hierarchical structure of trees and networks",
        ],
        references: [
            "Nesetril and Ossona de Mendez, Sparsity, Chapter 6 on tree-depth",
            "Pothen, Simon, and Liou, Partitioning sparse matrices with eigenvectors of graphs, 1990",
        ],
        workedExample:
            "A path on three vertices A-B-C has tree-depth 2: choose B, leaving two isolated vertices of depth 1, so the answer is 1 + 1 = 2. A star also has tree-depth 2 by choosing its hub.",
    },
    id: "tree-depth-decomposition",
    name: "Tree-Depth Decomposition",
    category: "tree",
    complexity: { time: "O(3^n)", space: "O(2^n)" },
    defaultInput: { parentMap: DEFAULT_PARENTS, ids: ["A", "B", "C", "D", "E", "F", "G"] },
    visualType: "tree",
    run,
    pseudocode: [
        "build the tree adjacency from the parent pointers",
        "define depth of the empty set as zero",
        "for a nonempty subtree try every vertex v as its top separator",
        "remove v and split the rest into connected components",
        "depth = 1 + the largest depth among those components",
        "keep the minimum over all v and memoize the choice",
        "done: the minimum is the tree-depth; ranks come from the chosen separators",
    ],
};

export default module;
