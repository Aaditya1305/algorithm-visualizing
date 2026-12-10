/**
 * tree-rotation-distance.ts - Rotation Distance Between Binary Trees
 *
 * A rotation rewires two edges around a node while keeping the inorder
 * sequence of leaves unchanged: ((A B) C) becomes (A (B C)) or the reverse.
 * The rotation graph of all binary trees on one inorder sequence is the Tamari
 * lattice. This module runs a breadth-first search over that graph and replays
 * a shortest chain of rotations from the source tree to the target tree.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

/** A binary tree written as a leaf value or a two-element child array. */
type Shape = number | [Shape, Shape];

interface RotationInput {
    source?: Shape;
    target?: Shape;
}

interface ParsedNode {
    id: string;
    lo: number;
    hi: number;
    leaf?: number;
    left?: ParsedNode;
    right?: ParsedNode;
}

const key = (shape: Shape): string => JSON.stringify(shape);

function parse(shape: Shape): ParsedNode {
    const rec = (node: Shape): ParsedNode => {
        if (Array.isArray(node)) {
            const left = rec(node[0]);
            const right = rec(node[1]);
            return { id: `N-${left.lo}-${right.hi}`, lo: left.lo, hi: right.hi, left, right };
        }
        return { id: `L-${node}`, lo: node, hi: node, leaf: node };
    };
    return rec(shape);
}

/** Every shape reachable with one rotation, with the rotated interval attached. */
function neighbors(shape: Shape): Array<{ shape: Shape; lo: number; hi: number }> {
    const out: Array<{ shape: Shape; lo: number; hi: number }> = [];
    const rec = (node: Shape, rebuild: (next: Shape) => Shape): void => {
        if (!Array.isArray(node)) {
            return;
        }
        const [left, right] = node;
        if (Array.isArray(left)) {
            const rotated: Shape = [left[0], [left[1], right]];
            out.push({ shape: rebuild(rotated), lo: parse(left).lo, hi: parse(node).hi });
        }
        if (Array.isArray(right)) {
            const rotated: Shape = [[left, right[0]], right[1]];
            out.push({ shape: rebuild(rotated), lo: parse(node).lo, hi: parse(right).hi });
        }
        rec(left, (next) => rebuild([next, right]));
        rec(right, (next) => rebuild([left, next]));
    };
    rec(shape, (next) => next);
    return out;
}

function shortestPath(source: Shape, target: Shape): {
    path: Array<{ shape: Shape; lo: number; hi: number }>;
    explored: number;
} {
    const targetKey = key(target);
    const startKey = key(source);
    if (startKey === targetKey) {
        return { path: [], explored: 1 };
    }
    const parent = new Map<string, { from: string; lo: number; hi: number; shape: Shape }>();
    const seen = new Set<string>([startKey]);
    const queue: Shape[] = [source];
    let found = false;
    while (queue.length > 0 && !found) {
        const current = queue.shift() as Shape;
        for (const next of neighbors(current)) {
            const nextKey = key(next.shape);
            if (seen.has(nextKey)) {
                continue;
            }
            seen.add(nextKey);
            parent.set(nextKey, { from: key(current), lo: next.lo, hi: next.hi, shape: next.shape });
            if (nextKey === targetKey) {
                found = true;
                break;
            }
            queue.push(next.shape);
        }
    }
    if (!found) {
        return { path: [], explored: seen.size };
    }
    const reversed: Array<{ shape: Shape; lo: number; hi: number }> = [];
    let cursor = targetKey;
    while (cursor !== startKey) {
        const entry = parent.get(cursor);
        if (!entry) {
            break;
        }
        reversed.push({ shape: entry.shape, lo: entry.lo, hi: entry.hi });
        cursor = entry.from;
    }
    reversed.reverse();
    return { path: reversed, explored: seen.size };
}

function shapeEntities(shape: Shape, hot?: { lo: number; hi: number }): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const root = parse(shape);
    const entities: VisualEntity[] = [];
    const edges: VisualEdge[] = [];
    const rec = (node: ParsedNode, parentId: string | null): void => {
        const state: EntityState =
            hot && node.lo >= hot.lo && node.hi <= hot.hi
                ? node.lo === hot.lo && node.hi === hot.hi
                    ? "active"
                    : "comparing"
                : node.leaf === undefined
                  ? "idle"
                  : "visited";
        entities.push({
            id: node.id,
            type: "node",
            label: node.leaf === undefined ? `[${node.lo},${node.hi}]` : String(node.leaf),
            value: node.leaf ?? node.id,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { parentId: parentId ?? "root", lo: node.lo, hi: node.hi },
        });
        if (parentId) {
            edges.push({
                id: `edge-${parentId}-${node.id}`,
                sourceId: parentId,
                targetId: node.id,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        if (node.left) {
            rec(node.left, node.id);
        }
        if (node.right) {
            rec(node.right, node.id);
        }
    };
    rec(root, null);
    return { entities, edges };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RotationInput | null) ?? {};
    const source: Shape = task.source ?? [[[1, 2], 3], [4, 5]];
    const target: Shape = task.target ?? [1, [2, [3, [4, 5]]]];

    let step = 0;
    const emit = (
        shape: Shape,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
        hot?: { lo: number; hi: number },
        final = false,
    ): VisualFrame => {
        const built = shapeEntities(shape, hot);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: final
                ? built.entities.map((entity) => ({ ...entity, state: "sorted" as const }))
                : built.entities,
            edges: final
                ? built.edges.map((edge) => ({ ...edge, state: "path" as const }))
                : built.edges,
            description,
            codeLineNumber,
            layout: "tree",
            meta: { shape: key(shape), ...meta },
        };
        step += 1;
        return frame;
    };

    yield emit(source, "Start from the source binary tree; leaves are numbered in inorder.", 0, {
        target: key(target),
    });

    yield emit(source, "Begin a breadth-first search from the source shape.", 1);

    const search = shortestPath(source, target);

    const generated = neighbors(source).length;
    yield emit(source, `Every shape offers one rotation per internal child: ${generated} first moves.`, 2, {
        generated,
    });

    yield emit(source, `Canonical keys collapse duplicate shapes; ${search.explored} shapes were explored.`, 3, {
        explored: search.explored,
    });

    if (search.path.length === 0 && key(source) !== key(target)) {
        yield emit(source, "The target is unreachable: rotations preserve the inorder leaf sequence.", 4, {
            reachable: false,
        });
        yield emit(source, "No rotation chain exists between these trees.", 6, { distance: -1 });
        return;
    }

    yield emit(source, `Target found after ${search.path.length} rotation(s).`, 4, {
        distance: search.path.length,
    });

    let current = source;
    for (const move of search.path) {
        current = move.shape;
        yield emit(
            current,
            `Rotate the subtree over leaves ${move.lo}..${move.hi}; inorder stays unchanged.`,
            5,
            { rotated: `${move.lo}-${move.hi}` },
            { lo: move.lo, hi: move.hi },
        );
    }

    yield emit(current, `Rotation distance is ${search.path.length}; the target shape is reached.`, 6, {
        distance: search.path.length,
        target: key(target),
    }, undefined, true);
}

const module: AlgorithmModule = {
    id: "tree-rotation-distance",
    name: "Tree Rotation Distance",
    category: "tree",
    complexity: { time: "O(C(n-1) * n)", space: "O(C(n-1) * n)" },
    defaultInput: {
        source: [[[1, 2], 3], [4, 5]],
        target: [1, [2, [3, [4, 5]]]],
    },
    visualType: "tree",
    run,
    pseudocode: [
        "encode both binary trees with the same inorder leaves",
        "start a breadth-first search from the source shape",
        "generate every left and right rotation of a shape",
        "key each shape canonically to avoid repeats",
        "stop when the target shape is dequeued",
        "replay the stored rotation chain from source",
        "return the number of rotations as the distance",
    ],
    education: {
        intuition:
            "Rotations are the local rewiring used by AVL, red-black, splay, and treap trees. They preserve the inorder sequence, so all trees on one leaf order form a connected graph called the Tamari lattice. The shortest number of rotations between two trees is their rotation distance, found by breadth-first search on small trees.",
        invariants: [
            "Every rotation preserves the inorder sequence of leaves.",
            "Each rotation changes exactly two parent-child links.",
            "Breadth-first search visits shapes in nondecreasing rotation distance.",
        ],
        correctness:
            "Breadth-first search explores the rotation graph in layers, so the first time it reaches the target it has used the fewest rotations possible. The replay uses the stored predecessor of each shape, which reconstructs a valid chain from source to target by induction on the search depth.",
        complexityRationale:
            "There are Catalan(n-1) binary tree shapes with n leaves. Each shape has n-1 internal nodes and at most two rotations per node, so generating neighbors costs O(n). The search therefore takes O(C(n-1) * n) time and stores one entry per shape, for O(C(n-1) * n) space.",
        uses: [
            "Measuring how far a balanced-tree update is from a target shape",
            "Exploring the Tamari lattice and its combinatorial properties",
            "Comparing parse trees and parenthesizations of the same expression",
        ],
        references: [
            "Sleator, Tarjan, and Thurston, Rotation Distance, Triangulations, and Hyperbolic Geometry, Journal of the American Mathematical Society, 1988",
            "Tamari, The Algebra of Bracketings and its Associated Hierarchy, 1962",
        ],
        workedExample:
            "For leaves 1..5, the source (((1 2) 3) (4 5)) reaches (1 (2 (3 (4 5)))) by rotating the root's left child upward and then rotating along the right spine. The module reports the exact count after searching all 14 shapes on five leaves.",
    },
};

export default module;
