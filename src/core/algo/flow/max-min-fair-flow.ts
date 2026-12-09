/**
 * max-min-fair-flow.ts – Max-Min Fair Flow (water filling)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Instead of maximizing total throughput, max-min fairness asks for the
 * allocation that makes the worst-off sink as well off as possible, then the
 * second worst, and so on. The feasible sink allocations of a single-source
 * network form a polymatroid: a vector x is feasible exactly when
 * x(U) ≤ r(U) for every subset U of sinks, where r(U) is the maximum flow
 * that can reach U.
 *
 * The algorithm is water filling. All active sinks rise together at a common
 * level L. The next level is L plus the smallest ratio
 * (r(U) − x(U)) / |U ∩ active| over all subsets, which is the point where a
 * cut becomes tight. A sink is then fixed if it reached its demand or if it
 * lies in a tight set, because raising it alone would violate that cut.
 * Repeat until every sink is fixed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^s · (max flow) · s) for s sinks and s water-filling stages
 *   Space: O(V + E + 2^s)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Sink nodes are labeled with their current allocation.
 *   - Fixed sinks are GREEN (sorted); active sinks are YELLOW (comparing).
 *   - The tight subset and the current level are reported in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The allocation is feasible: every subset respects its cut capacity.
 *   - No active sink can be raised without violating a tight set.
 *   - A sink never receives more than its demand.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

interface FairTask {
    edges?: Array<[string, string, number]>;
    source?: string;
    sinks?: Array<[string, number]>;
}

/** Maximum flow from `source` into the sink set, using a virtual super sink. */
function rankOf(
    source: string,
    sinkSet: string[],
    edgeList: Array<[string, string, number]>,
): number {
    const cap = new Map<string, number>();
    const adjacency = new Map<string, string[]>();
    const addArc = (u: string, v: string, capacity: number): void => {
        cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) + capacity);
        const forward = adjacency.get(u) ?? [];
        if (!forward.includes(v)) {
            forward.push(v);
        }
        adjacency.set(u, forward);
        const backward = adjacency.get(v) ?? [];
        if (!backward.includes(u)) {
            backward.push(u);
        }
        adjacency.set(v, backward);
    };
    let totalCapacity = 0;
    for (const [u, v, capacity] of edgeList) {
        addArc(u, v, capacity);
        totalCapacity += capacity;
    }
    const virtual = "__sink";
    for (const sink of sinkSet) {
        addArc(sink, virtual, totalCapacity + 1);
    }

    let total = 0;
    for (;;) {
        const parent = new Map<string, string>();
        parent.set(source, "");
        const queue: string[] = [source];
        while (queue.length > 0) {
            const u = queue.shift();
            if (u === undefined) {
                continue;
            }
            for (const v of adjacency.get(u) ?? []) {
                if (!parent.has(v) && (cap.get(`${u}→${v}`) ?? 0) > 0) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!parent.has(virtual)) {
            break;
        }
        let amount = Infinity;
        for (let v = virtual; v !== source; v = parent.get(v) ?? source) {
            const u = parent.get(v) ?? source;
            amount = Math.min(amount, cap.get(`${u}→${v}`) ?? 0);
        }
        if (!Number.isFinite(amount) || amount <= 0) {
            break;
        }
        for (let v = virtual; v !== source; v = parent.get(v) ?? source) {
            const u = parent.get(v) ?? source;
            cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) - amount);
            cap.set(`${v}→${u}`, (cap.get(`${v}→${u}`) ?? 0) + amount);
        }
        total += amount;
    }
    return total;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as FairTask | null) ?? {};
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 3],
        ["S", "B", 3],
        ["A", "T1", 2],
        ["A", "T2", 2],
        ["B", "T2", 2],
        ["B", "T3", 3],
    ];
    const source = task.source ?? "S";
    const sinkPairs: Array<[string, number]> = task.sinks ?? [
        ["T1", 1],
        ["T2", 4],
        ["T3", 4],
    ];
    const sinkNames = sinkPairs.map(([name]) => name);
    const demands = sinkPairs.map(([, demand]) => demand);
    const s = sinkNames.length;
    const maskCount = 1 << s;

    const vertices = [...new Set([source, ...edgeList.flatMap(([u, v]) => [u, v])])];
    const nodes = makeFlowNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, capacity], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(capacity),
        state: "idle",
        directed: true,
    }));
    const nodeByName = new Map(nodes.map((node) => [node.id.replace("node-", ""), node]));

    const rank = new Array<number>(maskCount).fill(0);
    for (let mask = 1; mask < maskCount; mask += 1) {
        const selected = sinkNames.filter((_, index) => (mask & (1 << index)) !== 0);
        rank[mask] = rankOf(source, selected, edgeList);
    }

    const allocation = new Array<number>(s).fill(0);
    const fixed = new Array<boolean>(s).fill(false);
    let level = 0;
    let step = 0;

    const maskValue = (mask: number): number => {
        let sum = 0;
        for (let index = 0; index < s; index += 1) {
            if ((mask & (1 << index)) !== 0) {
                sum += fixed[index] ? (allocation[index] ?? 0) : level;
            }
        }
        return sum;
    };
    const activeCount = (mask: number): number => {
        let count = 0;
        for (let index = 0; index < s; index += 1) {
            if ((mask & (1 << index)) !== 0 && !fixed[index]) {
                count += 1;
            }
        }
        return count;
    };
    const activeMask = (): number => {
        let mask = 0;
        for (let index = 0; index < s; index += 1) {
            if (!fixed[index]) {
                mask |= 1 << index;
            }
        }
        return mask;
    };

    const render = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            node.state = "unvisited";
        }
        sinkNames.forEach((name, index) => {
            const node = nodeByName.get(name);
            if (node) {
                node.label = `${name}=${(allocation[index] ?? 0).toFixed(2)}`;
                node.state = (fixed[index] ? "sorted" : "comparing") as EntityState;
            }
        });
        const sourceNode = nodeByName.get(source);
        if (sourceNode) {
            sourceNode.state = "pivot";
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                level: Number(level.toFixed(3)),
                allocations: allocation.map((value) => Number(value.toFixed(3))),
                demands,
                fixedCount: fixed.filter(Boolean).length,
                activeMask: activeMask(),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield render(`Max-min fair flow from ${source} to ${sinkNames.join(", ")} with demands ${demands.join(", ")}.`, 0);
    yield render("Every allocation starts at zero and every sink is active.", 1);
    yield render(
        `Ranks r(U) by max flow: ${Array.from({ length: maskCount }, (_, mask) => `${mask}:${rank[mask] ?? 0}`).join(" ")}.`,
        2,
    );

    let stages = 0;
    while (fixed.some((value) => !value) && stages < 12) {
        stages += 1;
        const active = activeMask();

        let tightMask = 0;
        let tightRatio = Infinity;
        for (let mask = 1; mask < maskCount; mask += 1) {
            const count = activeCount(mask);
            if (count === 0) {
                continue;
            }
            const ratio = ((rank[mask] ?? 0) - maskValue(mask)) / count;
            if (ratio < tightRatio - 1e-9) {
                tightRatio = ratio;
                tightMask = mask;
            }
        }
        if (!Number.isFinite(tightRatio)) {
            tightRatio = 0;
        }

        let demandGap = Infinity;
        for (let index = 0; index < s; index += 1) {
            if (!fixed[index]) {
                demandGap = Math.min(demandGap, (demands[index] ?? 0) - level);
            }
        }

        yield render(
            `At level ${level.toFixed(2)} the tightest set is mask ${tightMask} with slack ${((rank[tightMask] ?? 0) - maskValue(tightMask)).toFixed(2)}.`,
            3,
            { tightMask, tightRank: rank[tightMask] ?? 0 },
        );

        const increment = Math.max(0, Math.min(tightRatio, demandGap));
        yield render(
            `Next level is ${level.toFixed(2)} + min(${tightRatio.toFixed(2)}, ${Number.isFinite(demandGap) ? demandGap.toFixed(2) : "∞"}) = ${(level + increment).toFixed(2)}.`,
            4,
            { tightMask },
        );

        if (demandGap <= tightRatio + 1e-9) {
            yield render(`A sink demand is the next limit – stop the level at ${(level + increment).toFixed(2)}.`, 5);
        }

        level += increment;
        for (let index = 0; index < s; index += 1) {
            if (!fixed[index]) {
                allocation[index] = level;
            }
        }
        yield render(`Assign level ${level.toFixed(2)} to every active sink.`, 6);

        let changed = false;
        for (let index = 0; index < s; index += 1) {
            if (!fixed[index] && (demands[index] ?? 0) <= level + 1e-9) {
                fixed[index] = true;
                allocation[index] = demands[index] ?? 0;
                changed = true;
                yield render(`${sinkNames[index]} reached its demand ${demands[index]} and is fixed.`, 7);
            }
        }

        for (let index = 0; index < s; index += 1) {
            if (fixed[index]) {
                continue;
            }
            let minSlack = Infinity;
            for (let mask = 1; mask < maskCount; mask += 1) {
                if ((mask & (1 << index)) === 0) {
                    continue;
                }
                minSlack = Math.min(minSlack, (rank[mask] ?? 0) - maskValue(mask));
            }
            if (minSlack <= 1e-9) {
                fixed[index] = true;
                changed = true;
                yield render(`${sinkNames[index]} lies in a tight set and cannot rise further – fixed at ${level.toFixed(2)}.`, 8);
            }
        }

        if (!changed) {
            for (let index = 0; index < s; index += 1) {
                fixed[index] = true;
            }
        }

        if (fixed.some((value) => !value)) {
            yield render("Some sinks are still active – repeat the water filling.", 9);
        }
    }

    yield render(
        `Done: max-min fair allocation ${sinkNames.map((name, index) => `${name}=${(allocation[index] ?? 0).toFixed(2)}`).join(", ")}.`,
        10,
        { fair: true },
    );
}

/** The Max-Min Fair Flow module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fair sharing is not the same as maximizing throughput. Max-min fairness raises the worst-off user first: everyone grows together until a cut saturates or a demand is met, then the satisfied users are frozen and the rest keep growing. The feasible sink allocations form a polymatroid, so each subset of sinks has a capacity equal to the max flow that can reach it.",
        invariants: [
            "Every allocation vector satisfies x(U) ≤ r(U) for all subsets U of sinks.",
            "All active sinks share the same level L.",
            "A fixed sink is either at its demand or blocked by a tight set.",
        ],
        correctness:
            "Water filling raises the common level until a subset constraint becomes tight, which is exactly the largest level feasible for all active sinks simultaneously. A sink inside a tight set cannot be raised alone, and a sink at its demand cannot be raised at all, so fixing either is safe. When every sink is fixed, no active sink can improve without lowering one that is already at the same or lower level, which is the max-min fairness condition.",
        complexityRationale:
            "With s sinks there are 2^s subsets and each rank is one max-flow computation. Each water-filling stage scans all subsets, and there are at most s stages because at least one sink is fixed per stage. Space holds the rank table of size 2^s plus the network itself.",
        uses: [
            "Bandwidth sharing among competing flows in networks",
            "Fair resource allocation in operating systems and cloud schedulers",
            "Water distribution and utility rationing under a shared supply",
        ],
        references: [
            "D. Bertsekas and R. Gallager, Data Networks, max-min fairness chapter, 1992",
            "S. Fujishige, Submodular Functions and Optimization, polymatroid water filling, 2005",
            "J. M. Jaffe, Bottleneck Flow Control, IEEE Transactions on Communications, 1981",
        ],
        workedExample:
            "On the sample network with demands T1=1, T2=4, T3=4, all three rise to level 1, where T1 is satisfied. T2 and T3 continue together to 2.5, where the subset {T2,T3} is tight at its rank 5. The final allocation is 1, 2.5, 2.5, using the full source capacity of 6.",
    },
    id: "max-min-fair-flow",
    name: "Max-Min Fair Flow",
    category: "flow",
    complexity: { time: "O(2^s · MF · s)", space: "O(V + E + 2^s)" },
    defaultInput: {
        edges: [
            ["S", "A", 3],
            ["S", "B", 3],
            ["A", "T1", 2],
            ["A", "T2", 2],
            ["B", "T2", 2],
            ["B", "T3", 3],
        ],
        source: "S",
        sinks: [
            ["T1", 1],
            ["T2", 4],
            ["T3", 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the network capacities and the sink demands",
        "set every allocation to zero and every sink active",
        "for each subset U of sinks compute its rank r(U) as a max flow",
        "raise the active level L until some constraint becomes tight",
        "next level is L + min over U of (r(U) − x(U)) / |U ∩ active|",
        "stop raising at the smallest demand among active sinks",
        "assign the new level to every active sink",
        "fix sinks that reached their demand",
        "fix sinks that cannot be raised without violating a tight set",
        "repeat until every sink is fixed",
        "done: the allocation is max-min fair",
    ],
};

export default module;
