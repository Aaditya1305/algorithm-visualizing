/**
 * tree-quartet-distance.ts - Quartet Distance Between Two Trees
 *
 * A quartet is any four leaves. In a tree each quartet is either unresolved
 * or split into two pairs. The quartet distance counts four-leaf subsets that
 * the two trees split differently. This module reads each split by checking
 * whether the paths inside the two candidate pairs are vertex-disjoint.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
}

interface QuartetInput {
    first?: TreeSpec;
    second?: TreeSpec;
}

interface Built {
    adjacency: Map<string, string[]>;
    leaves: string[];
}

function build(spec: TreeSpec): Built {
    const adjacency = new Map<string, string[]>();
    for (const id of spec.ids) {
        adjacency.set(id, []);
    }
    for (const [child, parent] of Object.entries(spec.parentMap)) {
        if (parent && adjacency.has(child) && adjacency.has(parent)) {
            adjacency.get(child)?.push(parent);
            adjacency.get(parent)?.push(child);
        }
    }
    const leaves = spec.ids.filter((id) => (adjacency.get(id) ?? []).length <= 1);
    return { adjacency, leaves };
}

function path(adjacency: Map<string, string[]>, from: string, to: string): string[] {
    const parent = new Map<string, string | null>([[from, null]]);
    const queue = [from];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === to) {
            break;
        }
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!parent.has(neighbor)) {
                parent.set(neighbor, current);
                queue.push(neighbor);
            }
        }
    }
    const out: string[] = [];
    let cursor: string | null = to;
    while (cursor !== null) {
        out.push(cursor);
        cursor = parent.get(cursor) ?? null;
    }
    return out.reverse();
}

/** Returns "ab|cd" style split, or "unresolved" when the quartet is a star. */
function quartet(adjacency: Map<string, string[]>, leaves: [string, string, string, string]): string {
    const [a, b, c, d] = leaves;
    const pairings: Array<{ label: string; first: [string, string]; second: [string, string] }> = [
        { label: `${a}${b}|${c}${d}`, first: [a, b], second: [c, d] },
        { label: `${a}${c}|${b}${d}`, first: [a, c], second: [b, d] },
        { label: `${a}${d}|${b}${c}`, first: [a, d], second: [b, c] },
    ];
    for (const pairing of pairings) {
        const left = new Set(path(adjacency, pairing.first[0], pairing.first[1]));
        const right = path(adjacency, pairing.second[0], pairing.second[1]);
        if (right.every((vertex) => !left.has(vertex))) {
            return pairing.label;
        }
    }
    return "unresolved";
}

function combineEntities(
    first: TreeSpec,
    second: TreeSpec,
    hot: Set<string>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [
        {
            id: "pair-root",
            type: "node",
            label: "both trees",
            value: "pair-root",
            state: "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: "root" },
        },
    ];
    const edges: VisualEdge[] = [];
    const add = (spec: TreeSpec, prefix: string): void => {
        for (const id of spec.ids) {
            const parent = spec.parentMap[id] ?? null;
            entities.push({
                id: `${prefix}-${id}`,
                type: "node",
                label: id,
                value: id,
                state: hot.has(id) ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { parentId: parent ? `${prefix}-${parent}` : "pair-root", tree: prefix },
            });
            if (parent) {
                edges.push({
                    id: `${prefix}-edge-${parent}-${id}`,
                    sourceId: `${prefix}-${parent}`,
                    targetId: `${prefix}-${id}`,
                    label: "",
                    state: "idle",
                    directed: false,
                });
            }
        }
    };
    add(first, "a");
    add(second, "b");
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QuartetInput | null) ?? {};
    const first: TreeSpec = task.first ?? {
        parentMap: {
            A: "I1",
            B: "I1",
            E: "I2",
            F: "I2",
            D: "I3",
            I2: "I3",
            C: "I4",
            I3: "I4",
            I1: "I5",
            I4: "I5",
        },
        ids: ["I5", "I1", "A", "B", "I4", "C", "I3", "D", "I2", "E", "F"],
    };
    const second: TreeSpec = task.second ?? {
        parentMap: {
            A: "J1",
            C: "J1",
            J1: "J2",
            B: "J2",
            E: "J3",
            F: "J3",
            D: "J4",
            J3: "J4",
            J2: "J5",
            J4: "J5",
        },
        ids: ["J5", "J2", "J1", "A", "C", "B", "J4", "D", "J3", "E", "F"],
    };

    const builtFirst = build(first);
    const builtSecond = build(second);
    const shared = builtFirst.leaves.filter((leaf) => builtSecond.leaves.includes(leaf)).sort();

    let step = 0;
    const emit = (
        hot: Set<string>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
        final = false,
    ): VisualFrame => {
        const combined = combineEntities(first, second, hot);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: final
                ? combined.entities.map((entity) => ({ ...entity, state: "sorted" as const }))
                : combined.entities,
            edges: final
                ? combined.edges.map((edge) => ({ ...edge, state: "path" as const }))
                : combined.edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta,
        };
        step += 1;
        return frame;
    };

    yield emit(new Set(), "Two trees on a shared leaf set; trees are drawn under one virtual root.", 0, {
        leaves: shared,
    });

    const quartets: Array<[string, string, string, string]> = [];
    for (let i = 0; i < shared.length; i += 1) {
        for (let j = i + 1; j < shared.length; j += 1) {
            for (let k = j + 1; k < shared.length; k += 1) {
                for (let l = k + 1; l < shared.length; l += 1) {
                    quartets.push([shared[i] as string, shared[j] as string, shared[k] as string, shared[l] as string]);
                }
            }
        }
    }

    let differing = 0;
    let shown = 0;
    for (const leaves of quartets) {
        const set = new Set<string>(leaves);
        const topologyFirst = quartet(builtFirst.adjacency, leaves);
        const topologySecond = quartet(builtSecond.adjacency, leaves);
        const differs = topologyFirst !== topologySecond;
        if (differs) {
            differing += 1;
        }
        if (shown < 10) {
            yield emit(set, `Four-leaf subset ${leaves.join("")}: read the induced split.`, 1, {
                quartet: leaves,
            });
            yield emit(set, `First tree induces ${topologyFirst}.`, 2, {
                quartet: leaves,
                topology: topologyFirst,
            });
            yield emit(set, `Second tree induces ${topologySecond}.`, 3, {
                quartet: leaves,
                topology: topologySecond,
            });
            yield emit(set, differs ? "The splits differ; add one to the distance." : "The splits agree; no change.", 4, {
                quartet: leaves,
                differs,
                differing,
            });
            shown += 1;
        }
    }

    const total = quartets.length;
    yield emit(
        new Set(),
        `Quartet distance is ${differing} of ${total} four-leaf subsets (${total === 0 ? 0 : (differing / total).toFixed(3)}).`,
        5,
        { differing, total, distance: total === 0 ? 0 : differing / total },
        true,
    );
}

const module: AlgorithmModule = {
    id: "tree-quartet-distance",
    name: "Quartet Distance",
    category: "tree",
    complexity: { time: "O(n^5)", space: "O(n)" },
    defaultInput: {
        first: {
            parentMap: {
                A: "I1",
                B: "I1",
                E: "I2",
                F: "I2",
                D: "I3",
                I2: "I3",
                C: "I4",
                I3: "I4",
                I1: "I5",
                I4: "I5",
            },
            ids: ["I5", "I1", "A", "B", "I4", "C", "I3", "D", "I2", "E", "F"],
        },
        second: {
            parentMap: {
                A: "J1",
                C: "J1",
                J1: "J2",
                B: "J2",
                E: "J3",
                F: "J3",
                D: "J4",
                J3: "J4",
                J2: "J5",
                J4: "J5",
            },
            ids: ["J5", "J2", "J1", "A", "C", "B", "J4", "D", "J3", "E", "F"],
        },
    },
    visualType: "tree",
    run,
    pseudocode: [
        "list the leaves shared by both trees",
        "for every four-leaf subset",
        "   read the induced quartet from the first tree",
        "   read the induced quartet from the second tree",
        "   count the subset when the two quartets differ",
        "return differing quartets over all quartets",
    ],
    education: {
        intuition:
            "A quartet is the smallest informative piece of a phylogenetic tree: four leaves either form a star or split into two pairs. Two trees disagree on a quartet exactly when they split it differently. Counting those disagreements gives a fine-grained distance that sees local rearrangements Robinson-Foulds can miss.",
        invariants: [
            "A resolved quartet has exactly one pairing whose within-pair paths are vertex-disjoint.",
            "An unresolved quartet has no such pairing.",
            "The distance is zero exactly when every shared quartet agrees.",
        ],
        correctness:
            "In a tree, the minimal subtree spanning four leaves is either a star with one branch point or a path with two branch points. In the resolved case the two cherry paths are vertex-disjoint, and every other pairing shares the internal path, so the disjointness test identifies the split uniquely. Comparing the two identified splits for each four-leaf subset therefore counts exactly the quartets on which the trees disagree.",
        complexityRationale:
            "There are O(n^4) four-leaf subsets. For each one the module walks O(n) vertices to build at most three pairs of paths, so the time is O(n^5). The trees, queues, and path sets are each O(n), so space is O(n).",
        uses: [
            "Comparing phylogenetic trees beyond split-based distances",
            "Evaluating tree inference methods on simulated data",
            "Measuring how far a tree rearrangement moved a topology",
        ],
        references: [
            "Estabrook, McMorris, and Meacham, Comparison of Undirected Phylogenetic Trees Based on Subtrees of Four Evolutionary Units, Systematic Zoology, 1985",
            "Brodal, Fagerberg, and Pedersen, Computing the Quartet Distance Between Trees in O(n log n) Time, ACM-SIAM Symposium on Discrete Algorithms, 2001",
        ],
        workedExample:
            "For leaves A, B, C, D, a tree with cherries (A, B) and (C, D) yields the split AB|CD, while a tree with cherries (A, C) and (B, D) yields AC|BD. That one four-leaf subset contributes one to the distance, even though both trees may have identical sets of nontrivial splits elsewhere.",
    },
};

export default module;
