/**
 * frog-jump.ts – Frog Jump
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stones sit at increasing positions. A frog starts on stone 0 with a jump of
 * length 1, and from a jump of length k it may jump k-1, k, or k+1 onto another
 * stone. The DP stores, for every stone, the set of jump lengths that can land
 * there:
 *
 *   reach[s] = { k : some earlier stone can reach s with a jump of k }
 *
 * A jump length is propagated only when a stone exists at s + next.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * J) where J is the number of distinct reachable jumps
 *   Space: O(n * J)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current stone is BLUE (active).
 *   - A tentative jump is YELLOW (comparing).
 *   - A jump that reaches a stone is GREEN (path).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_POSITIONS = [0, 1, 3, 5, 6, 8, 12, 17];

interface Jump {
    from: number;
    to: number;
}

function stoneNodes(
    positions: number[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    return positions.map((position, index) => ({
        id: `stone-${index}`,
        type: "node",
        label: String(position),
        value: position,
        state: states.get(index) ?? "unvisited",
        x: position * 30,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, position },
    }));
}

function jumpEdges(jumps: Jump[], state: EntityState): VisualEdge[] {
    return jumps.map((jump, index) => ({
        id: `jump-${index}-${jump.from}-${jump.to}`,
        sourceId: `stone-${jump.from}`,
        targetId: `stone-${jump.to}`,
        label: "",
        state,
        directed: true,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { positions?: number[] } | null) ?? {};
    const positions = [...(task.positions ?? DEFAULT_POSITIONS)].sort((a, b) => a - b);
    const n = positions.length;
    const positionToIndex = new Map<number, number>();
    positions.forEach((position, index) => positionToIndex.set(position, index));

    const reach: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    reach[0]?.add(1);
    const taken: Jump[] = [];
    let step = 0;

    const reachMeta = () => reach.map((set) => [...set].sort((a, b) => a - b));

    yield {
        stepNumber: step,
        entities: stoneNodes(positions, new Map<number, EntityState>([[0, "active"]])),
        edges: [],
        description: `Stone 0 starts with reachable jump {1}; ${n} stones in total.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { reach: reachMeta() },
    };
    step += 1;

    for (let s = 0; s < n; s += 1) {
        const jumps = [...(reach[s] ?? new Set<number>())].sort((a, b) => a - b);
        if (jumps.length === 0) {
            continue;
        }

        yield {
            stepNumber: step,
            entities: stoneNodes(positions, new Map<number, EntityState>([[s, "active"]])),
            edges: jumpEdges(taken, "path"),
            description: `Stone ${s} at ${positions[s]} can be reached with jumps {${jumps.join(", ")}}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { stone: s, jumps },
        };
        step += 1;

        for (const k of jumps) {
            yield {
                stepNumber: step,
                entities: stoneNodes(positions, new Map<number, EntityState>([[s, "comparing"]])),
                edges: jumpEdges(taken, "path"),
                description: `From stone ${s}, try jump length ${k}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { stone: s, jump: k },
            };
            step += 1;

            for (const next of [k - 1, k, k + 1]) {
                if (next <= 0) {
                    continue;
                }
                const landing = positions[s] ?? 0;
                const target = positionToIndex.get(landing + next);
                const tentative: Jump[] =
                    target === undefined ? [] : [{ from: s, to: target }];
                const attemptStates = new Map<number, EntityState>([[s, "comparing"]]);
                if (target !== undefined) {
                    attemptStates.set(target, "comparing");
                }
                yield {
                    stepNumber: step,
                    entities: stoneNodes(positions, attemptStates),
                    edges: [...jumpEdges(taken, "path"), ...jumpEdges(tentative, "comparing")],
                    description:
                        target === undefined
                            ? `Jump ${next} from stone ${s} lands at ${landing + next}: no stone there.`
                            : `Jump ${next} from stone ${s} lands on stone ${target}.`,
                    codeLineNumber: 3,
                    layout: "point",
                    meta: { stone: s, jump: k, next, landing: landing + next },
                };
                step += 1;

                if (target !== undefined && !(reach[target]?.has(next) ?? false)) {
                    reach[target]?.add(next);
                    taken.push({ from: s, to: target });
                    yield {
                        stepNumber: step,
                        entities: stoneNodes(
                            positions,
                            new Map<number, EntityState>([
                                [s, "active"],
                                [target, "path"],
                            ]),
                        ),
                        edges: jumpEdges(taken, "path"),
                        description: `Mark jump ${next} reachable at stone ${target}.`,
                        codeLineNumber: 4,
                        layout: "point",
                        meta: { stone: target, jump: next, reach: reachMeta() },
                    };
                    step += 1;
                }
            }
        }
    }

    const crossable = (reach[n - 1]?.size ?? 0) > 0;
    yield {
        stepNumber: step,
        entities: stoneNodes(
            positions,
            new Map<number, EntityState>([[n - 1, crossable ? "sorted" : "error"]]),
        ),
        edges: jumpEdges(taken, "path"),
        description: crossable
            ? `The last stone is reachable: the frog can cross.`
            : `The last stone is not reachable: the frog is stuck.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { crossable, reach: reachMeta() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: stoneNodes(positions, new Map()),
        edges: jumpEdges(taken, "path"),
        description: `Result: ${crossable ? "crossable" : "not crossable"}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { crossable },
    };
}

const module: AlgorithmModule = {
    id: "frog-jump",
    name: "Frog Jump",
    category: "dynamic-programming",
    complexity: { time: "O(n·J)", space: "O(n·J)" },
    defaultInput: { positions: DEFAULT_POSITIONS },
    visualType: "graph",
    run,
    pseudocode: [
        "set reachable jumps at stone 0 to {1}",
        "for each stone s in increasing order:",
        "  for each jump k reachable at s:",
        "    for next in {k-1, k, k+1} with next > 0:",
        "      if a stone sits at s + next: mark next reachable at that stone",
        "answer <- true when the last stone has any reachable jump",
        "done: report whether the frog can cross",
    ],
    education: {
        intuition:
            "The only thing that matters on arrival at a stone is how long the last jump was, because the next jump can differ by at most one. So each stone carries a set of feasible jump lengths, and the sets are propagated forward to stones that actually exist.",
        invariants: [
            "reach[s] contains only jump lengths that can land exactly on stone s.",
            "Every set entry was produced by a valid jump from an earlier stone.",
            "Stones are processed left to right, so no later stone can change an earlier set.",
        ],
        correctness:
            "Any valid route to stone s ends with some jump k, and its next move is k-1, k, or k+1 onto a stone. The propagation enumerates exactly these moves, so it discovers every reachable state. Conversely each marked entry corresponds to a real chain of jumps, so no state is marked falsely. The frog crosses iff the final stone has a nonempty set.",
        complexityRationale:
            "Each stone stores at most O(n) distinct jump lengths, and each state tries three successors, giving O(n * J) time and space for J states per stone.",
        uses: [
            "Reachability with bounded changes between moves",
            "Game and puzzle state propagation",
            "Teaching set-valued DP states",
        ],
        references: [
            "LeetCode 403, Frog Jump",
            "Cormen et al., Introduction to Algorithms, Chapter 15",
        ],
        workedExample:
            "From positions [0,1,3,5,6,8,12,17], the frog jumps 1 to stone 1, 2 to stone 3, 2 to stone 5, 1 to stone 6, 2 to stone 8, 4 to stone 12, and 5 to stone 17, so crossing succeeds.",
    },
};

export default module;
