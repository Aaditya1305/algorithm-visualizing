/**
 * parallel-list-ranking.ts - Parallel List Ranking by Pointer Jumping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linked list stored as a successor array has no index arithmetic, so finding
 * each node's distance to the end is awkward in parallel. Pointer jumping fixes
 * that: every node keeps a rank (nodes reachable including itself) and a suffix
 * sum, and in each round it adds its successor's rank and suffix sum and then
 * replaces its successor by its successor's successor. Distances double every
 * round, so after O(log n) rounds every pointer is -1 and each node knows its
 * rank and the sum of the tail it heads.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) work, O(log n) depth
 *   Space: O(n) for the rank, suffix, and successor arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per list element, positioned by index, with an arrow to its
 *     current successor.
 *   - Nodes updated in this round are yellow; the final ranks are green.
 *   - Metadata carries the successor, rank, and suffix sum arrays.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualEdge, VisualFrame } from "@/types";

interface ListInput {
    next?: number[];
    values?: number[];
}

function makeNodes(
    rank: number[],
    suffix: number[],
    next: number[],
    active: Set<number>,
    final: boolean,
): VisualEntity[] {
    return rank.map((value, index) => {
        let state: EntityState = "idle";
        if (final) state = "sorted";
        else if (active.has(index)) state = "comparing";
        return {
            id: `node-${index}`,
            type: "node" as const,
            label: `${index}:r${value}`,
            value: suffix[index] ?? 0,
            state,
            x: 60 + index * 84,
            y: 110,
            width: 0,
            height: 0,
            metadata: { index, next: next[index] ?? -1, rank: value, suffix: suffix[index] ?? 0 },
        };
    });
}

function makeEdges(next: number[], active: Set<number>): VisualEdge[] {
    const edges: VisualEdge[] = [];
    next.forEach((target, index) => {
        if (target < 0) return;
        edges.push({
            id: `edge-${index}`,
            sourceId: `node-${index}`,
            targetId: `node-${target}`,
            label: "next",
            state: active.has(index) ? "path" : "idle",
            directed: true,
        });
    });
    return edges;
}

/** The parallel list ranking generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ListInput | null) ?? {};
    const suppliedNext = Array.isArray(task.next) ? task.next.map((value) => Math.floor(Number(value))) : [];
    const n = suppliedNext.length > 0 ? suppliedNext.length : 6;
    const next: number[] = Array.from({ length: n }, (_, index) => {
        const target = suppliedNext.length > 0 ? suppliedNext[index] ?? -1 : [2, -1, 4, 1, 5, 3][index] ?? -1;
        return target >= 0 && target < n && target !== index ? target : -1;
    });
    const values: number[] = Array.from({ length: n }, (_, index) =>
        Array.isArray(task.values) && index < task.values.length
            ? Number(task.values[index]) || 0
            : [5, 3, 8, 1, 9, 2][index] ?? 1,
    );

    let rank = Array.from({ length: n }, () => 1);
    let suffix = [...values];
    let pointers = [...next];
    const maxRounds = Math.max(1, Math.ceil(Math.log2(n + 1)) + 2);
    let round = 0;
    let step = 0;

    const emit = (
        codeLine: number,
        description: string,
        active: Set<number>,
        final = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeNodes(rank, suffix, pointers, active, final),
            edges: makeEdges(pointers, active),
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                round,
                next: [...pointers],
                rank: [...rank],
                suffix: [...suffix],
                settled: pointers.every((target) => target === -1),
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `List of ${n} node(s) with successor array [${next.join(", ")}].`, new Set());
    yield emit(1, "Every rank starts at one and every suffix sum starts at the node's own value.", new Set());

    while (pointers.some((target) => target !== -1) && round < maxRounds) {
        round += 1;
        yield emit(2, `Round ${round}: some pointers are still not -1, so keep jumping.`, new Set());

        const active = new Set<number>();
        const newRank = [...rank];
        const newSuffix = [...suffix];
        for (let index = 0; index < n; index += 1) {
            const target = pointers[index]!;
            if (target < 0) continue;
            newRank[index] = rank[index]! + rank[target]!;
            newSuffix[index] = suffix[index]! + suffix[target]!;
            active.add(index);
        }
        rank = newRank;
        suffix = newSuffix;
        yield emit(3, `Added the successor's rank and suffix sum into ${active.size} node(s).`, active);

        const newPointers = [...pointers];
        for (let index = 0; index < n; index += 1) {
            const target = pointers[index]!;
            if (target >= 0) newPointers[index] = pointers[target]!;
        }
        pointers = newPointers;
        yield emit(4, `Jumped every pointer to its successor's successor.`, active);

        if (pointers.every((target) => target === -1)) {
            yield emit(5, `All pointers are -1 after ${round} round(s), within the log bound.`, new Set());
        }
    }

    yield emit(
        6,
        `Done: ranks [${rank.join(", ")}] and suffix sums [${suffix.join(", ")}].`,
        new Set(),
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In an array each element's position is its index, but in a linked list you must follow arrows. Pointer jumping makes the arrows longer and the bookkeeping richer at the same time: every node absorbs its successor's summary and then skips over it. The distance represented doubles each round, so a few rounds cover a long list.",
        invariants: [
            "For every node, rank counts the nodes on the current jump path including itself.",
            "For every node, suffix is the sum of values on that same jump path.",
            "The successor pointer always points to the node at the end of the current jump.",
            "Nodes with successor -1 already hold their final rank and suffix sum.",
        ],
        correctness:
            "Induction over rounds: initially each jump is one node, so rank one and suffix equal to the value are correct. If the invariant holds before a round, following the successor and then its successor concatenates two adjacent jump paths, so adding ranks and suffix sums gives the summary of the longer path and the new pointer lands at its end. Once the pointer is -1 the path reaches the list end, so the summary is the full tail.",
        complexityRationale:
            "Each round touches every node once, so a round is O(n) work with all nodes independent. The jump length doubles each round, so after O(log n) rounds every pointer reaches the end, giving O(n log n) total work and O(log n) depth.",
        uses: [
            "Parallel tree contraction and Euler-tour evaluation",
            "Rooting and prefix computations on irregular linked structures",
            "The classical PRAM benchmark for pointer-based algorithms",
        ],
        references: [
            "Hillis and Steele, Data Parallel Algorithms, 1986",
            "Jaja, An Introduction to Parallel Algorithms, Chapter 3",
        ],
        workedExample:
            "For the chain 0 to 2 to 4 to 5 to 3 to 1, round one gives node 0 rank two and successor 4. Round two gives rank four and successor 3, and round three reaches -1 with rank six, which is the whole list.",
    },
    id: "parallel-list-ranking",
    name: "Parallel List Ranking",
    category: "parallel-distributed",
    complexity: { time: "O(n log n) work, O(log n) depth", space: "O(n)" },
    defaultInput: {
        next: [2, -1, 4, 1, 5, 3],
        values: [5, 3, 8, 1, 9, 2],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the successor array and node values, ending each list at -1",
        "initialize each rank to one and each suffix sum to its own value",
        "while some node still has a successor",
        "for every node with a successor, add the successor's rank and suffix sum",
        "jump the successor pointer to the successor's successor",
        "repeat until every pointer is -1 after at most log n rounds",
        "done: each rank is the distance to the end and each suffix sum covers the tail",
    ],
};

export default module;
