/**
 * tree-hosoya-index.ts – Hosoya Index of a Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hosoya index Z(T) is the number of matchings of a graph, counting the
 * empty matching. A matching is a set of edges with no shared endpoint, so
 * Z(T) also counts the ways to place disjoint dominoes on the tree.
 *
 * On a tree the count follows from two values per vertex, computed in
 * post-order:
 *
 *   free[v]  = matchings of the subtree with v left unmatched
 *            = product over children c of total[c]
 *   total[v] = free[v] + sum over children c of
 *              free[c] · product over the other children d of total[d]
 *
 * The second term chooses the child c matched to v; c must then be unmatched
 * inside its own subtree, and the other children are independent.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n) for the two tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being processed is YELLOW (comparing).
 *   - Finished subtrees are GREEN (sorted).
 *   - The child considered for a matching edge is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - A path on n vertices has Z equal to the (n+1)-st Fibonacci number.
 *   - A star with k leaves has Z = k + 1.
 *   - Z is multiplicative over disjoint unions of trees.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { parentMap?: Record<string, string | null>; ids?: string[] } | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                B: "A",
                C: "A",
                D: "B",
                E: "B",
                F: "C",
                G: "E",
                H: "G",
            },
        ),
    );
    const ids = task.ids ?? ["A", "B", "C", "D", "E", "F", "G", "H"];

    const nodes = makeTreeNodes(parentMap, ids);
    const edges = makeTreeEdges(parentMap, ids);
    const nodeById = new Map(nodes.map((node) => [node.id, node]));

    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap.get(id) ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(parent)?.push(id);
            adjacency.get(id)?.push(parent);
        }
    }

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "tree",
        meta,
    });

    if (ids.length === 0) {
        yield snap("Empty tree – the only matching is the empty one.", 0, { hosoya: 1 });
        return;
    }

    const root = ids[0] as string;
    const parent = new Map<string, string | null>([[root, null]]);
    const order: string[] = [];
    const queue: string[] = [root];
    for (let i = 0; i < queue.length; i += 1) {
        const current = queue[i] as string;
        order.push(current);
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!parent.has(neighbor)) {
                parent.set(neighbor, current);
                queue.push(neighbor);
            }
        }
    }

    yield snap(`Root the tree at ${root} for a post-order matching count.`, 0, {
        n: ids.length,
        root,
    });

    const free = new Map<string, number>();
    const total = new Map<string, number>();

    for (let i = order.length - 1; i >= 0; i -= 1) {
        const vertex = order[i] as string;
        const node = nodeById.get(`node-${vertex}`);
        if (node) {
            node.state = "comparing";
        }
        const children = (adjacency.get(vertex) ?? []).filter(
            (child) => parent.get(child) === vertex,
        );
        yield snap(`Process ${vertex} after all of its children.`, 1, {
            vertex,
            children: children.length,
        });

        let unmatched = 1;
        for (const child of children) {
            unmatched *= total.get(child) ?? 1;
        }
        free.set(vertex, unmatched);
        yield snap(
            `Leave ${vertex} unmatched: multiply total[child] for ${children.length} child(ren) → ${unmatched}.`,
            2,
            { vertex, free: unmatched },
        );

        let all = unmatched;
        for (const chosen of children) {
            const chosenNode = nodeById.get(`node-${chosen}`);
            if (chosenNode) {
                chosenNode.state = "pivot";
            }
            let others = 1;
            for (const other of children) {
                if (other !== chosen) {
                    others *= total.get(other) ?? 1;
                }
            }
            const term = (free.get(chosen) ?? 0) * others;
            all += term;
            if (chosenNode) {
                chosenNode.state = "sorted";
            }
            yield snap(`Match ${vertex}–${chosen}: free[${chosen}] × other totals = ${term}.`, 3, {
                vertex,
                child: chosen,
                term,
            });
        }
        total.set(vertex, all);
        if (node) {
            node.state = "sorted";
        }
        yield snap(`${vertex}: free = ${unmatched}, total = ${all}.`, 3, {
            vertex,
            free: unmatched,
            total: all,
        });
    }

    const hosoya = total.get(root) ?? 1;
    yield snap(`The root total is the Hosoya index: ${hosoya}.`, 4, { hosoya });

    for (const node of nodes) {
        node.state = "sorted";
    }
    yield snap(`Done – ${hosoya} matching(s) including the empty one.`, 5, { hosoya });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Count the ways to pick disjoint edges of a tree. Root the tree and solve each subtree bottom-up. A vertex either stays unmatched, in which case every child subtree is free to do anything, or it is matched to exactly one child, in which case that child must stay unmatched inside its own subtree and the remaining children are independent.",
        invariants: [
            "free[v] counts matchings of the subtree where v has no matched child.",
            "total[v] counts all matchings of the subtree, whether or not v is matched.",
            "Distinct choices in different child subtrees never share an endpoint.",
        ],
        correctness:
            "Induct on subtree height. A matching of the subtree either leaves v unmatched, contributing any matching from each child (product of totals), or uses exactly one edge v-c, contributing a matching where c is unmatched (free[c]) times any matching in the other children (product of their totals). These cases are disjoint and exhaustive, so the recurrence equals the true count. The root's total is therefore the number of matchings of the whole tree.",
        complexityRationale:
            "Each vertex is processed once and each parent-child edge is examined a constant number of times when computing products, so the running time is linear. The free and total tables store one number per vertex.",
        uses: [
            "Counting dimer coverings in statistical mechanics",
            "Computing the matching polynomial of a tree",
            "Molecular descriptors such as the Hosoya index in chemistry",
            "Sanity checks for matching algorithms",
        ],
        references: [
            "H. Hosoya, Topological index, Bull. Chem. Soc. Japan 44 (1971)",
            "C. Godsil and I. Gutman, On the theory of the matching polynomial, 1981",
            "R. P. Stanley, Enumerative Combinatorics, Volume 1",
        ],
        workedExample:
            "On the path A-B-C, the leaf C has free = total = 1. Vertex B gets free = 1 and total = 1 + 1 = 2. Vertex A gets free = 2 and total = 2 + 1 = 3. The three matchings are empty, A-B, and B-C, matching the fourth Fibonacci number.",
    },
    id: "tree-hosoya-index",
    name: "Tree Hosoya Index",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" },
        ids: ["A", "B", "C", "D", "E", "F", "G", "H"],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "root the tree at any vertex",
        "process vertices in post-order",
        "free[v] ← product of total[child] over all children",
        "total[v] ← free[v] + sum over children c of free[c] × product of other totals",
        "the Hosoya index is total[root]",
        "done: report the number of matchings",
    ],
};

export default module;
