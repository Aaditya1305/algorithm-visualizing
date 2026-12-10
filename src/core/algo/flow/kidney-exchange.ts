/**
 * kidney-exchange.ts – Kidney Exchange (Maximum Cycle Packing)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Donor-patient pairs form a directed graph: an arc i → j means the donor of
 * pair i is compatible with the patient of pair j. A directed cycle of length
 * L can be executed simultaneously – every patient in the cycle receives a
 * kidney – so maximizing transplants means packing vertex-disjoint directed
 * cycles, with a cap on cycle length because long chains are logistically
 * hard. This module enumerates the short cycles and solves the packing exactly
 * with branch and bound.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in the worst case – O(2^V) branch-and-bound nodes
 *   Space: O(V + E + C) for the graph, cycles, and recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cycle under consideration is YELLOW (comparing).
 *   - A cycle that cannot join because of a shared patient is RED (error).
 *   - Accepted cycles are CYAN (path); covered patients are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Cycles of length 2 and 3 dominate real exchanges; the cap is tunable.
 *   - Branch and bound is exact, unlike a greedy longest-cycle heuristic.
 *   - The upper bound counts unmatched patients, so it is admissible.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface LogEntry {
    action: "take" | "skip" | "best";
    cycle: string[];
    usedMask: number;
    count: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: Array<[string, string]>;
            maxCycleLength?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E", "F"];
    const edgeList: Array<[string, string]> = task.edges ?? [
        ["A", "B"],
        ["B", "A"],
        ["C", "D"],
        ["D", "C"],
        ["D", "E"],
        ["E", "D"],
        ["E", "F"],
        ["F", "E"],
        ["E", "C"],
    ];
    const maxCycleLength = Math.max(2, task.maxCycleLength ?? 3);

    const index = new Map(vertices.map((v, i) => [v, i]));
    const adjacency = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [u, v] of edgeList) {
        if (!adjacency.has(u)) adjacency.set(u, []);
        adjacency.get(u)?.push(v);
    }
    for (const list of adjacency.values()) list.sort((a, b) => a.localeCompare(b));

    const nodes: VisualEntity[] = vertices.map((label) => ({
        id: `node-${label}`,
        type: "node",
        label,
        value: label,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { label },
    }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges: VisualEdge[] = edgeList.map(([u, v], i) => ({
        id: `edge-${i}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: "",
        state: "idle",
        directed: true,
    }));

    // Enumerate each simple cycle once, anchored at its smallest-index vertex.
    const cycles: string[][] = [];
    for (const start of vertices) {
        const path = [start];
        const onPath = new Set([start]);
        const dfs = (u: string): void => {
            for (const v of adjacency.get(u) ?? []) {
                if (v === start) {
                    if (path.length >= 2) cycles.push([...path]);
                    continue;
                }
                if (path.length >= maxCycleLength) continue;
                if (onPath.has(v)) continue;
                if ((index.get(v) ?? 0) <= (index.get(start) ?? 0)) continue;
                path.push(v);
                onPath.add(v);
                dfs(v);
                onPath.delete(v);
                path.pop();
            }
        };
        dfs(start);
    }
    cycles.sort(
        (a, b) => b.length - a.length || a.join("→").localeCompare(b.join("→")),
    );

    const total = vertices.length;
    const popcount = (mask: number): number => {
        let bits = mask;
        let count = 0;
        while (bits !== 0) {
            bits &= bits - 1;
            count += 1;
        }
        return count;
    };
    const cycleMask = (cycle: string[]): number =>
        cycle.reduce((mask, v) => mask | (1 << (index.get(v) ?? 0)), 0);
    const maskVertices = (mask: number): string[] =>
        vertices.filter((_, i) => (mask & (1 << i)) !== 0);

    // Exact branch and bound, logging only the informative decisions.
    const log: LogEntry[] = [];
    const selection: string[][] = [];
    let bestCount = 0;
    let bestSelection: string[][] = [];

    const search = (i: number, usedMask: number, count: number): void => {
        if (count + (total - popcount(usedMask)) <= bestCount) {
            return;
        }
        if (i >= cycles.length) {
            if (count > bestCount) {
                bestCount = count;
                bestSelection = selection.map((cycle) => [...cycle]);
                log.push({
                    action: "best",
                    cycle: selection.flat(),
                    usedMask,
                    count,
                });
            }
            return;
        }
        const cycle = cycles[i] ?? [];
        const bits = cycleMask(cycle);
        if ((bits & usedMask) === 0) {
            selection.push(cycle);
            log.push({ action: "take", cycle, usedMask: usedMask | bits, count: count + cycle.length });
            search(i + 1, usedMask | bits, count + cycle.length);
            selection.pop();
        } else {
            log.push({ action: "skip", cycle, usedMask, count });
        }
        search(i + 1, usedMask, count);
    };
    search(0, 0, 0);

    const setNode = (v: string, state: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = state;
    };
    const clear = (): void => {
        for (const node of nodes) node.state = "unvisited";
        for (const edge of edges) edge.state = "idle";
    };
    const colorCycle = (cycle: string[], state: EntityState): void => {
        for (const v of cycle) setNode(v, state);
        for (let i = 0; i < cycle.length; i += 1) {
            const from = cycle[i];
            const to = cycle[(i + 1) % cycle.length];
            const edge = edges.find(
                (e) => e.sourceId === `node-${from}` && e.targetId === `node-${to}`,
            );
            if (edge) edge.state = state;
        }
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    clear();
    // Frame for pseudocode line 0: the compatibility graph.
    yield snap(
        `Kidney exchange on ${vertices.length} pairs and ${edgeList.length} compatibility arcs (cycle cap ${maxCycleLength}).`,
        0,
        { cycles: 0, covered: 0 },
    );

    // Frame for pseudocode line 1: the enumerated cycles.
    yield snap(
        `Enumerated ${cycles.length} simple directed cycles: ${cycles.map((c) => c.join("→")).join(", ")}.`,
        1,
        { cycles: cycles.length, covered: 0 },
    );

    // Frame for pseudocode line 2: longest cycles first.
    yield snap(
        `Sorted cycles longest first to find large exchanges early: ${cycles.map((c) => `${c.join("→")}(${c.length})`).join(", ")}.`,
        2,
        { cycles: cycles.length, covered: 0 },
    );

    // Frame for pseudocode line 3: branch and bound starts.
    yield snap(
        "Branch on each cycle: include it when it is vertex-disjoint, otherwise skip it, and prune with the unmatched-patient bound.",
        3,
        { cycles: cycles.length, covered: 0 },
    );

    for (const entry of log) {
        clear();
        for (const v of maskVertices(entry.usedMask)) setNode(v, "visited");
        if (entry.action === "take") {
            colorCycle(entry.cycle, "path");
            yield snap(
                `Take ${entry.cycle.join("→")}→${entry.cycle[0]} – covered patients now ${entry.count}.`,
                4,
                { cycles: cycles.length, covered: entry.count },
            );
        } else if (entry.action === "skip") {
            colorCycle(entry.cycle, "error");
            yield snap(
                `Skip ${entry.cycle.join("→")}→${entry.cycle[0]} – it shares a patient with an accepted cycle.`,
                5,
                { cycles: cycles.length, covered: entry.count },
            );
        } else {
            for (const cycle of bestSelection) colorCycle(cycle, "sorted");
            yield snap(
                `New best solution: ${entry.count} patients transplanted by ${bestSelection.map((c) => c.join("→")).join(" and ")}.`,
                6,
                { cycles: cycles.length, covered: entry.count },
            );
        }
    }

    clear();
    for (const cycle of bestSelection) colorCycle(cycle, "sorted");
    // Frame for pseudocode line 7: the optimum.
    yield snap(
        `Kidney exchange complete: ${bestCount} patients covered by ${bestSelection.length} cycle${bestSelection.length === 1 ? "" : "s"} (${bestSelection.map((c) => c.join("→")).join(" and ")}).`,
        7,
        { cycles: cycles.length, covered: bestCount },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A compatible donor-patient pair points to the patients it can help. A directed cycle can be executed all at once because every patient in it receives a kidney, so the goal is to pack disjoint cycles, capped at a practical length. Enumerating short cycles turns the problem into a small set-packing instance that branch and bound solves exactly.",
        invariants: [
            "Accepted cycles are vertex-disjoint, so no patient appears twice.",
            "The upper bound counts every unmatched patient as potentially coverable.",
            "A solution is recorded only when it improves the incumbent.",
        ],
        correctness:
            "Every feasible exchange is a set of vertex-disjoint cycles of allowed length, and every such set is feasible because each cycle can run simultaneously. The search considers include and exclude for every candidate, so it visits every feasible packing. Pruning only removes branches whose best possible completion cannot beat the incumbent, which preserves optimality.",
        complexityRationale:
            "The worst case explores exponentially many packings, bounded by 2^V nodes with the admissible bound. Storing the graph, the enumerated cycles, and the recursion path takes O(V + E + C) space.",
        uses: [
            "Kidney paired-donation programs",
            "Multi-agent exchange where trades must be simultaneous",
            "Any maximum cycle packing with a length cap",
        ],
        references: [
            "A. Roth, T. Sönmez, and M. U. Ünver, \"Kidney Exchange\", Quarterly Journal of Economics, 2004",
            "D. Abraham, A. Blum, and T. Sandholm, \"Clearing Algorithms for Barter Exchange Markets\", EC 2007",
        ],
        workedExample:
            "Cycles A↔B, C↔D, and E↔F cover six patients, while the longer cycle C→D→E→C covers only three and blocks the other two. Branch and bound tries the 3-cycle first but ends with the three 2-cycles, covering 6.",
    },
    id: "kidney-exchange",
    name: "Kidney Exchange",
    category: "flow",
    complexity: { time: "O(2^V) worst case", space: "O(V + E + C)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E", "F"],
        edges: [
            ["A", "B"],
            ["B", "A"],
            ["C", "D"],
            ["D", "C"],
            ["D", "E"],
            ["E", "D"],
            ["E", "F"],
            ["F", "E"],
            ["E", "C"],
        ],
        maxCycleLength: 3,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the compatibility graph: arc i → j means donor i can give to patient j",
        "enumerate simple directed cycles up to the maximum allowed length",
        "sort candidate cycles by length, longest first",
        "branch on each candidate cycle: include it or skip it",
        "include a cycle when none of its vertices is already matched",
        "prune when the remaining vertices cannot beat the best solution",
        "record a new best solution whenever more patients are covered",
        "done: report the selected cycles and the covered patients",
    ],
};

export default module;
