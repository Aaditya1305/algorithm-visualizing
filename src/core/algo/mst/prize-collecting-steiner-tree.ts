/**
 * prize-collecting-steiner-tree.ts - Prize-Collecting Steiner Tree.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every terminal either gets connected to the root or is left out and its
 * prize is paid. The optimal connected part is a Steiner tree over some subset
 * S of terminals, so the answer is
 *
 *     min over S of ( SteinerTree(S ∪ {root}) + sum of prizes outside S ).
 *
 * Steiner tree costs for all subsets come from the Dreyfus-Wagner dynamic
 * program: merge two smaller trees at a vertex, then relax along edges with
 * Dijkstra. A final subset scan picks the best trade-off between wiring cost
 * and forfeited prizes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(3^k * V + 2^k * (E log V)) for k terminals
 *   Space: O(2^k * V)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Terminals are labeled with their prize; the root is marked.
 *   - Edges of the current Steiner tree are CYAN (path).
 *   - The vertex being extended flashes COMPARING; included terminals HIGHLIGHT.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Paying every prize (S empty) is always feasible.
 *   - The DP value never exceeds a brute-force edge-subset optimum.
 *   - Reconstruction connects root and every terminal of the chosen subset.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface PcInput {
    vertices?: string[];
    root?: string;
    terminals?: Array<{ vertex: string; prize: number }>;
    edges?: Array<[string, string, number]>;
}

type Choice = { type: "merge"; sub: number } | { type: "edge"; prev: number; edgeId: number };

const INF = Number.POSITIVE_INFINITY;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PcInput | null) ?? {};
    const vertices = task.vertices ?? ["A", "B", "C", "D", "E"];
    const root = task.root ?? "A";
    const terminalInput = task.terminals ?? [
        { vertex: "C", prize: 6 },
        { vertex: "D", prize: 5 },
        { vertex: "E", prize: 2 },
    ];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["A", "B", 2],
        ["B", "C", 1],
        ["B", "D", 6],
        ["C", "D", 2],
        ["D", "E", 3],
        ["A", "E", 9],
        ["B", "E", 4],
    ];

    const index = new Map(vertices.map((vertex, i) => [vertex, i]));
    const n = vertices.length;
    const rootIdx = index.get(root) ?? 0;
    const terminals = terminalInput.filter((terminal) => index.has(terminal.vertex));
    const k = terminals.length;
    const rootBit = k;
    const total = k + 1;
    const terminalVertex = [...terminals.map((terminal) => terminal.vertex), root];
    const prizes = [...terminals.map((terminal) => terminal.prize), 0];
    const totalPrize = terminals.reduce((sum, terminal) => sum + terminal.prize, 0);

    const adjacency: Array<Array<{ to: number; weight: number; edgeId: number }>> = Array.from(
        { length: n },
        () => [],
    );
    const edgeEnds: Array<[number, number]> = [];
    edgeList.forEach(([a, b, weight], edgeId) => {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia === undefined || ib === undefined) return;
        adjacency[ia]?.push({ to: ib, weight, edgeId });
        adjacency[ib]?.push({ to: ia, weight, edgeId });
        edgeEnds[edgeId] = [ia, ib];
    });

    const dp: number[][] = Array.from({ length: 1 << total }, () => new Array<number>(n).fill(INF));
    const choice: Array<Array<Choice | undefined>> = Array.from({ length: 1 << total }, () =>
        new Array<Choice | undefined>(n).fill(undefined),
    );

    for (let bit = 0; bit < total; bit += 1) {
        const vertex = index.get(terminalVertex[bit] as string);
        if (vertex !== undefined) (dp[1 << bit] as number[])[vertex] = 0;
    }

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        treeEdges: Set<number>,
        mask: number,
        focus: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const treeNodes = new Set<number>();
        for (const edgeId of treeEdges) {
            const ends = edgeEnds[edgeId];
            if (ends) {
                treeNodes.add(ends[0]);
                treeNodes.add(ends[1]);
            }
        }
        const entities: VisualEntity[] = vertices.map((vertex, i) => {
            const terminalBit = terminalVertex.indexOf(vertex);
            const inMask = terminalBit >= 0 && (mask & (1 << terminalBit)) !== 0;
            let state: EntityState = "unvisited";
            if (i === focus) state = "comparing";
            else if (treeNodes.has(i)) state = "path";
            else if (inMask) state = "highlight";
            return {
                id: `node-${vertex}`,
                type: "node" as const,
                label:
                    terminalBit >= 0 && terminalBit < k
                        ? `${vertex}(${prizes[terminalBit]})`
                        : vertex,
                value: vertex,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { root: i === rootIdx, terminal: terminalBit >= 0 && terminalBit < k },
            };
        });
        const edges: VisualEdge[] = edgeList.map(([a, b, weight], edgeId) => ({
            id: `edge-${edgeId}`,
            sourceId: `node-${a}`,
            targetId: `node-${b}`,
            label: String(weight),
            state: treeEdges.has(edgeId) ? "path" : "idle",
            directed: false,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: { mask: mask.toString(2).padStart(total, "0"), ...meta },
        };
        step += 1;
        return frame;
    };

    const reconstruct = (mask: number, vertex: number, out: Set<number>): void => {
        const decision = choice[mask]?.[vertex];
        if (!decision) return;
        if (decision.type === "merge") {
            reconstruct(decision.sub, vertex, out);
            reconstruct(mask ^ decision.sub, vertex, out);
        } else {
            out.add(decision.edgeId);
            reconstruct(mask, decision.prev, out);
        }
    };

    yield snap(
        `Prize-collecting Steiner tree: root ${root}, terminals ${terminals.map((terminal) => `${terminal.vertex}(${terminal.prize})`).join(", ")}.`,
        0,
        new Set(),
        0,
        rootIdx,
        { terminals: k, totalPrize },
    );
    yield snap(
        `Initialize the DP: dp[single terminal][its vertex] = 0, everything else infinite.`,
        1,
        new Set(),
        1 << rootBit,
        rootIdx,
    );

    for (let mask = 1; mask < 1 << total; mask += 1) {
        const row = dp[mask] as number[];
        let merged = false;
        for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
            const other = mask ^ sub;
            if (other === 0) continue;
            const left = dp[sub] as number[];
            const right = dp[other] as number[];
            for (let vertex = 0; vertex < n; vertex += 1) {
                const candidate = (left[vertex] as number) + (right[vertex] as number);
                if (candidate < (row[vertex] as number)) {
                    row[vertex] = candidate;
                    (choice[mask] as Array<Choice | undefined>)[vertex] = { type: "merge", sub };
                    merged = true;
                }
            }
        }
        if (merged) {
            const bestMerge = Math.min(...row);
            yield snap(
                `Merge step for mask ${mask.toString(2)}: best combined tree value ${bestMerge}.`,
                2,
                new Set(),
                mask,
                rootIdx,
                { bestMerge: Number.isFinite(bestMerge) ? bestMerge : -1 },
            );
        }

        const queue: number[] = [];
        const settled = new Array<boolean>(n).fill(false);
        for (let vertex = 0; vertex < n; vertex += 1) {
            if (Number.isFinite(row[vertex])) queue.push(vertex);
        }
        while (queue.length > 0) {
            let pick = 0;
            for (let i = 1; i < queue.length; i += 1) {
                if ((row[queue[i] as number] as number) < (row[queue[pick] as number] as number))
                    pick = i;
            }
            const u = queue.splice(pick, 1)[0] as number;
            if (settled[u]) continue;
            settled[u] = true;
            for (const { to, weight, edgeId } of adjacency[u] ?? []) {
                const candidate = (row[u] as number) + weight;
                if (candidate < (row[to] as number)) {
                    row[to] = candidate;
                    (choice[mask] as Array<Choice | undefined>)[to] = {
                        type: "edge",
                        prev: u,
                        edgeId,
                    };
                    queue.push(to);
                }
            }
        }

        let bestVertex = 0;
        for (let vertex = 1; vertex < n; vertex += 1) {
            if ((row[vertex] as number) < (row[bestVertex] as number)) bestVertex = vertex;
        }
        const treeEdges = new Set<number>();
        if (Number.isFinite(row[bestVertex])) reconstruct(mask, bestVertex, treeEdges);
        yield snap(
            `Relax mask ${mask.toString(2)}: cheapest connection ${Number.isFinite(row[bestVertex]) ? row[bestVertex] : "unreachable"} ending at ${vertices[bestVertex]}.`,
            3,
            treeEdges,
            mask,
            bestVertex,
            { dpValue: Number.isFinite(row[bestVertex]) ? (row[bestVertex] as number) : -1 },
        );
    }

    let best = INF;
    let chosen = 0;
    for (let subset = 0; subset < 1 << k; subset += 1) {
        const mask = subset | (1 << rootBit);
        const cost = (dp[mask] as number[])[rootIdx] as number;
        const kept = terminals.reduce(
            (sum, terminal, i) => (subset & (1 << i) ? sum + terminal.prize : sum),
            0,
        );
        const value = cost + (totalPrize - kept);
        const labels = terminals
            .filter((_, i) => subset & (1 << i))
            .map((terminal) => terminal.vertex);
        if (value < best) {
            best = value;
            chosen = subset;
        }
        yield snap(
            `Subset {${labels.join(", ")}}: Steiner cost ${Number.isFinite(cost) ? cost : "unreachable"} + forfeited ${totalPrize - kept} = ${Number.isFinite(value) ? value : "unreachable"}.`,
            4,
            new Set(),
            mask,
            rootIdx,
            {
                subset: labels.join(","),
                value: Number.isFinite(value) ? value : -1,
            },
        );
    }

    const finalMask = chosen | (1 << rootBit);
    const finalEdges = new Set<number>();
    const kept = terminals.reduce(
        (sum, terminal, i) => (chosen & (1 << i) ? sum + terminal.prize : sum),
        0,
    );
    const chosenLabels = terminals
        .filter((_, i) => chosen & (1 << i))
        .map((terminal) => terminal.vertex);
    yield snap(
        `Keep {${chosenLabels.join(", ")}}: best total ${best} with forfeited prizes ${totalPrize - kept}.`,
        5,
        new Set(),
        finalMask,
        rootIdx,
        { chosen: chosenLabels.join(","), best },
    );
    reconstruct(finalMask, rootIdx, finalEdges);
    yield snap(
        `Done: connect {${chosenLabels.join(", ")}} to the root for ${best - (totalPrize - kept)} and forfeit ${totalPrize - kept}; total ${best}.`,
        6,
        finalEdges,
        finalMask,
        rootIdx,
        {
            best,
            steinerCost: best - (totalPrize - kept),
            forfeited: totalPrize - kept,
            chosen: chosenLabels.join(","),
            treeEdges: [...finalEdges].sort((a, b) => a - b).join(","),
            final: true,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A terminal is worth connecting only if the wiring is cheaper than its prize. For a fixed set of terminals the best wiring is a Steiner tree, so we compute Steiner costs for every subset and then choose the subset that minimizes wiring plus the prizes we give up.",
        invariants: [
            "dp[mask][v] is the cheapest tree connecting the terminals in mask and vertex v.",
            "Merging splits at one vertex never increases cost.",
            "The final scan compares a feasible solution for every terminal subset.",
        ],
        correctness:
            "Dreyfus-Wagner is exact because any Steiner tree has a branch vertex where two subtrees of a partition meet (the merge step) and edge extensions are shortest paths (the Dijkstra step). For a prize-collecting optimum, take the terminals connected to the root: replacing that connected part by a minimum Steiner tree can only reduce cost, so evaluating every subset with SteinerTree(S ∪ root) + prizes outside S covers the optimum and the minimum is attained.",
        complexityRationale:
            "There are 2^k subsets, each merging over sub-subsets in O(3^k) total vertex work, plus a Dijkstra per subset in O(2^k (E log V)). Storing the DP table and the reconstruction choices takes O(2^k V).",
        uses: [
            "Network design where some customers are optional",
            "Facility location with connection costs and penalties",
            "Phylogenetic and clustering problems with priors on inclusion",
        ],
        references: [
            "Dreyfus and Wagner, The Steiner Problem in Graphs, 1971",
            "Bienstock, Goemans, Simchi-Levi, and Williamson, A Primal-Dual Approximation Algorithm for the Prize-Collecting Steiner Tree Problem, 1993",
        ],
        workedExample:
            "Root A, terminals C(6), D(5), E(2). Connecting only C and D costs A-B 2, B-C 1, C-D 2 = 5 and forfeits E's prize 2, total 7. Connecting all three costs at least 8, so the optimum is 7.",
    },
    id: "prize-collecting-steiner-tree",
    name: "Prize-Collecting Steiner Tree",
    category: "mst",
    complexity: { time: "O(3^k V + 2^k E log V)", space: "O(2^k V)" },
    defaultInput: {
        vertices: ["A", "B", "C", "D", "E"],
        root: "A",
        terminals: [
            { vertex: "C", prize: 6 },
            { vertex: "D", prize: 5 },
            { vertex: "E", prize: 2 },
        ],
        edges: [
            ["A", "B", 2],
            ["B", "C", 1],
            ["B", "D", 6],
            ["C", "D", 2],
            ["D", "E", 3],
            ["A", "E", 9],
            ["B", "E", 4],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph, the root, the terminals, and their prizes",
        "dp[mask][v] = cheapest tree connecting the terminals in mask and vertex v",
        "merge: dp[mask][v] = min over splits dp[sub][v] + dp[mask-sub][v]",
        "relax along edges with Dijkstra to finish each mask",
        "for each terminal subset S: cost(S) = dp[S+root][root] + prizes outside S",
        "keep the S with minimum cost and reconstruct its tree",
        "done: the tree plus forfeited prizes is the optimal prize-collecting solution",
    ],
};

export default module;
