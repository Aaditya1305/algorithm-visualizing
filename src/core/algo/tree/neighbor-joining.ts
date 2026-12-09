/**
 * neighbor-joining.ts – Neighbor Joining
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Neighbor joining builds an unrooted phylogenetic tree from a matrix of
 * pairwise distances. At each step it does not simply merge the closest pair,
 * because close leaves may be pulled together by a long shared branch.
 * Instead it corrects each distance by the average distance of its two
 * clusters from everything else:
 *
 *   Q(i, j) = (m − 2)·D(i, j) − r(i) − r(j),
 *
 * where m is the number of clusters left and r(i) is the sum of distances from
 * i. The pair with the smallest Q is joined under a new node, with limb
 * lengths derived from D and the r values, and the matrix shrinks by one row
 * and column using D(u, k) = (D(i, k) + D(j, k) − D(i, j)) / 2. On an additive
 * matrix the method reconstructs the tree exactly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) – O(V) joins, each over an O(V^2) matrix
 *   Space: O(V^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair being evaluated is YELLOW (comparing).
 *   - The newly created internal node is GREEN (sorted).
 *   - The final tree is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Joins are chosen by Q, not by raw distance.
 *   - Limb lengths may be negative for non-additive data.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeNodes } from "./tree-util";

const DEFAULT_TAXA = ["A", "B", "C", "D"];
const DEFAULT_MATRIX = [
    [0, 5, 9, 9],
    [5, 0, 10, 10],
    [9, 10, 0, 8],
    [9, 10, 8, 0],
];

type TreeEdge = { source: string; target: string; length: number };

function round(value: number): number {
    return Math.round(value * 10000) / 10000;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { taxa?: string[]; matrix?: number[][] } | null) ?? {};
    const taxa = task.taxa ?? DEFAULT_TAXA;
    const matrix = task.matrix ?? DEFAULT_MATRIX;
    const n = taxa.length;

    const active: string[] = [...taxa];
    const distances = new Map<string, number>();
    const key = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
    const get = (a: string, b: string): number =>
        a === b ? 0 : (distances.get(key(a, b)) ?? Number.POSITIVE_INFINITY);
    const set = (a: string, b: string, value: number): void => {
        if (a !== b) {
            distances.set(key(a, b), value);
        }
    };
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            set(taxa[i] as string, taxa[j] as string, matrix[i]?.[j] ?? 0);
        }
    }

    const parentMap = new Map<string, string | null>(taxa.map((taxon) => [taxon, null]));
    const nodeIds: string[] = [...taxa];
    const edges: TreeEdge[] = [];
    const stateOf = new Map<string, EntityState>();
    let counter = 0;
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeTreeNodes(parentMap, nodeIds).map((node) => ({
            ...node,
            state: stateOf.get(node.id) ?? "unvisited",
        })),
        edges: edges.map((edge) => ({
            id: `edge-${edge.source}-${edge.target}`,
            sourceId: `node-${edge.source}`,
            targetId: `node-${edge.target}`,
            label: String(round(edge.length)),
            state: "idle",
            directed: false,
        })),
        description,
        codeLineNumber,
        layout: "tree",
        meta,
    });

    yield snap("Started from the taxa and the distance matrix.", 0, {
        taxa: n,
        clusters: active.length,
    });
    step += 1;

    if (n < 2) {
        yield snap("At least two taxa are needed to build a tree.", 7, { clusters: active.length });
        return;
    }

    while (active.length > 2) {
        const m = active.length;
        yield snap(`There are ${m} clusters left, so another join is needed.`, 1, {
            clusters: m,
        });
        step += 1;

        const r = new Map<string, number>();
        for (const a of active) {
            let sum = 0;
            for (const b of active) {
                if (a !== b) {
                    sum += get(a, b);
                }
            }
            r.set(a, sum);
        }
        yield snap(
            `Computed r values: ${active.map((a) => `${a}=${round(r.get(a) ?? 0)}`).join(", ")}.`,
            2,
            { clusters: m },
        );
        step += 1;

        let bestI = active[0] as string;
        let bestJ = active[1] as string;
        let bestQ = Number.POSITIVE_INFINITY;
        const qValues: string[] = [];
        for (let i = 0; i < active.length; i += 1) {
            for (let j = i + 1; j < active.length; j += 1) {
                const a = active[i] as string;
                const b = active[j] as string;
                const q = (m - 2) * get(a, b) - (r.get(a) ?? 0) - (r.get(b) ?? 0);
                qValues.push(`${a},${b}:${round(q)}`);
                if (q < bestQ - 1e-12 || (Math.abs(q - bestQ) <= 1e-12 && `${a}|${b}` < `${bestI}|${bestJ}`)) {
                    bestQ = q;
                    bestI = a;
                    bestJ = b;
                }
            }
        }
        if (bestI > bestJ) {
            const swap = bestI;
            bestI = bestJ;
            bestJ = swap;
        }
        yield snap(`Q values are ${qValues.join("; ")}.`, 3, {
            pairs: qValues.length,
        });
        step += 1;

        for (const node of stateOf.keys()) {
            stateOf.set(node, "unvisited");
        }
        stateOf.set(`node-${bestI}`, "comparing");
        stateOf.set(`node-${bestJ}`, "comparing");
        yield snap(`Chose the pair (${bestI}, ${bestJ}) with Q = ${round(bestQ)}.`, 4, {
            pair: `${bestI},${bestJ}`,
            q: round(bestQ),
        });
        step += 1;

        const dij = get(bestI, bestJ);
        const limbI = 0.5 * dij + ((r.get(bestI) ?? 0) - (r.get(bestJ) ?? 0)) / (2 * (m - 2));
        const limbJ = dij - limbI;
        const u = `u${counter}`;
        counter += 1;
        nodeIds.push(u);
        parentMap.set(bestI, u);
        parentMap.set(bestJ, u);
        parentMap.set(u, null);
        edges.push({ source: bestI, target: u, length: limbI });
        edges.push({ source: bestJ, target: u, length: limbJ });
        stateOf.set(`node-${u}`, "sorted");
        yield snap(
            `Joined ${bestI} and ${bestJ} under ${u} with limbs ${round(limbI)} and ${round(limbJ)}.`,
            5,
            { node: u, limbI: round(limbI), limbJ: round(limbJ) },
        );
        step += 1;

        for (const k of active) {
            if (k === bestI || k === bestJ) {
                continue;
            }
            set(u, k, (get(bestI, k) + get(bestJ, k) - dij) / 2);
        }
        const remaining = active.filter((a) => a !== bestI && a !== bestJ);
        active.length = 0;
        active.push(...remaining, u);
        yield snap(
            `Updated the matrix: ${u} is now ${round(get(u, remaining[0] ?? u))} away from ${remaining[0] ?? u}.`,
            6,
            { clusters: active.length },
        );
        step += 1;
    }

    const a = active[0] as string;
    const b = active[1] as string;
    const dab = get(a, b);
    const root = `u${counter}`;
    counter += 1;
    nodeIds.push(root);
    parentMap.set(a, root);
    parentMap.set(b, root);
    parentMap.set(root, null);
    edges.push({ source: a, target: root, length: dab / 2 });
    edges.push({ source: b, target: root, length: dab / 2 });
    stateOf.set(`node-${root}`, "sorted");
    yield snap(`Joined the last two clusters ${a} and ${b} under ${root}.`, 7, {
        root,
        distance: round(dab),
    });
    step += 1;

    for (const id of nodeIds) {
        stateOf.set(`node-${id}`, "sorted");
    }
    yield snap(
        `Done: the neighbor-joining tree has ${nodeIds.length} nodes and ${edges.length} edges.`,
        7,
        { nodes: nodeIds.length, edges: edges.length },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Merging the closest pair fails when two leaves hang off a long shared branch. Neighbor joining subtracts each cluster's average distance to everything else, so a pair is chosen when it is close to each other relative to how far each is from the rest. That criterion identifies a true cherry on an additive matrix.",
        invariants: [
            "Every active cluster appears exactly once in the distance matrix.",
            "Limb lengths are computed from the same Q that selected the pair.",
            "The reconstructed path length between any two leaves equals their original distance on additive data.",
        ],
        correctness:
            "For an additive metric the Q criterion is minimized exactly by a cherry, a pair of leaves with a common neighbor, and the limb formulas recover the true edge lengths. Contracting that cherry preserves additivity of the reduced matrix, so induction on the number of taxa shows the method reconstructs the unique tree realizing the distances. For noisy data the same steps give a least-squares-flavored heuristic.",
        complexityRationale:
            "There are at most n−1 joins. Computing all r values and all Q values costs O(m^2) at a step with m clusters, and the matrix update costs O(m), so the total is O(n^3). The distance map holds O(n^2) entries.",
        uses: [
            "Rapid phylogenetic tree reconstruction from sequence distances",
            "Clustering taxa when a hierarchical tree is a reasonable model",
            "Producing a starting topology for likelihood refinement",
        ],
        references: [
            "Saitou and Nei, The neighbor-joining method (1987)",
            "Studier and Keppler, A note on the neighbor-joining algorithm (1988)",
            "Felsenstein, Inferring Phylogenies, Chapter 11",
        ],
        workedExample:
            "For the additive matrix of A, B, C, D with A–B close and C–D close, the first Q minimum is one of those cherries. Joining it and updating the matrix leaves a smaller additive instance, and the second join completes the tree whose leaf-to-leaf path lengths reproduce every entry of the input.",
    },
    id: "neighbor-joining",
    name: "Neighbor Joining",
    category: "tree",
    complexity: { time: "O(V³)", space: "O(V²)" },
    defaultInput: { taxa: DEFAULT_TAXA, matrix: DEFAULT_MATRIX },
    visualType: "tree",
    run,
    pseudocode: [
        "start with each taxon as a leaf cluster and the distance matrix D",
        "while more than two clusters remain",
        "compute r(i) = sum of distances from cluster i",
        "compute Q(i, j) = (m − 2)·D(i, j) − r(i) − r(j)",
        "pick the pair (i, j) with the smallest Q",
        "join i and j under a new node u with limb lengths",
        "set D(u, k) = (D(i, k) + D(j, k) − D(i, j)) / 2 and drop i, j",
        "join the last two clusters and done: the neighbor-joining tree",
    ],
};

export default module;
