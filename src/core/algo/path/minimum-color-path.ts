/**
 * minimum-color-path.ts - Minimum Color Path (minimum label path).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every edge carries a color, and the cost of a path is the number of
 * distinct colors on it. The search runs 0-1 BFS over states (vertex, set of
 * colors used): taking an edge of an already-used color costs 0, a new color
 * costs 1. Because a state records the exact color set, the first time the
 * target is popped its cost is minimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^C * (V + E)) for C colors in the worst case
 *   Space: O(2^C * V) for the state distances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The popped vertex is YELLOW (comparing); the target is HIGHLIGHT.
 *   - Edges whose color is already used are BLUE (active).
 *   - The final route is CYAN (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Adding an edge of a known color never increases the cost.
 *   - The state set makes the search exact, unlike plain BFS on vertices.
 *   - The reported path and its color count agree by construction.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface McInput {
    graph?: Record<string, Array<[string, string]>>;
    start?: string;
    target?: string;
}

const popcount = (value: number): number => {
    let count = 0;
    let x = value;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as McInput | null) ?? {};
    const graph: Record<string, Array<[string, string]>> = task.graph ?? {
        A: [
            ["B", "red"],
            ["C", "blue"],
        ],
        B: [
            ["C", "green"],
            ["D", "blue"],
            ["E", "yellow"],
        ],
        C: [
            ["D", "red"],
            ["E", "yellow"],
        ],
        D: [["E", "green"]],
        E: [],
    };
    const labels = [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph).flatMap((list) => list.map(([neighbor]) => neighbor)),
        ]),
    ];
    const index = new Map(labels.map((label, i) => [label, i]));
    const colorIndex = new Map<string, number>();
    for (const list of Object.values(graph)) {
        for (const [, color] of list)
            if (!colorIndex.has(color)) colorIndex.set(color, colorIndex.size);
    }
    const adjacency: Array<Array<{ to: number; color: number; colorName: string }>> = Array.from(
        { length: labels.length },
        () => [],
    );
    const edgeList: Array<{ from: number; to: number; color: number; colorName: string }> = [];
    for (const [from, list] of Object.entries(graph)) {
        for (const [to, colorName] of list) {
            const a = index.get(from);
            const b = index.get(to);
            if (a === undefined || b === undefined) continue;
            const color = colorIndex.get(colorName) ?? 0;
            adjacency[a]?.push({ to: b, color, colorName });
            edgeList.push({ from: a, to: b, color, colorName });
        }
    }

    const start = index.has(task.start ?? "") ? (task.start as string) : (labels[0] ?? "A");
    const target = index.has(task.target ?? "")
        ? (task.target as string)
        : (labels[labels.length - 1] ?? "A");
    const startIdx = index.get(start) as number;
    const targetIdx = index.get(target) as number;

    const keyOf = (vertex: number, mask: number): string => `${vertex}|${mask}`;
    const dist = new Map<string, number>();
    const prev = new Map<string, { vertex: number; mask: number }>();
    const startKey = keyOf(startIdx, 0);
    dist.set(startKey, 0);
    const deque: Array<{ vertex: number; mask: number }> = [{ vertex: startIdx, mask: 0 }];

    let step = 0;
    let current: { vertex: number; mask: number } = { vertex: startIdx, mask: 0 };
    let finalState: { vertex: number; mask: number } | null = null;

    const snap = (
        description: string,
        codeLineNumber: number,
        focus: { vertex: number; mask: number },
        pathEdges: Set<number> = new Set(),
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = labels.map((label, i) => {
            let state: EntityState = "unvisited";
            if (i === focus.vertex) state = "comparing";
            else if (i === targetIdx) state = "highlight";
            else if ([...dist.keys()].some((key) => key.startsWith(`${i}|`))) state = "visited";
            return {
                id: `node-${label}`,
                type: "node" as const,
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { start: i === startIdx, target: i === targetIdx },
            };
        });
        const edges: VisualEdge[] = edgeList.map((edge, edgeId) => ({
            id: `edge-${edgeId}`,
            sourceId: `node-${labels[edge.from]}`,
            targetId: `node-${labels[edge.to]}`,
            label: edge.colorName,
            state: pathEdges.has(edgeId)
                ? "path"
                : (focus.mask & (1 << edge.color)) !== 0
                  ? "active"
                  : "idle",
            directed: true,
        }));
        const frame: VisualFrame = {
            stepNumber: step,
            entities,
            edges,
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                vertex: labels[focus.vertex] as string,
                colors: popcount(focus.mask),
                mask: focus.mask,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield snap(
        `Minimum color path from ${start} to ${target}: ${colorIndex.size} colors, state = (vertex, colors used).`,
        0,
        current,
        new Set(),
        { start, target },
    );
    yield snap(`Start state (${start}, empty set) with cost 0.`, 1, current);

    while (deque.length > 0) {
        const state = deque.shift() as { vertex: number; mask: number };
        const key = keyOf(state.vertex, state.mask);
        const recorded = dist.get(key) ?? Number.POSITIVE_INFINITY;
        if (popcount(state.mask) > recorded) continue;
        current = state;
        yield snap(
            `Pop ${labels[state.vertex]} using {${
                [...colorIndex]
                    .filter(([, bit]) => state.mask & (1 << bit))
                    .map(([name]) => name)
                    .join(", ") || "none"
            }} at cost ${popcount(state.mask)}.`,
            2,
            state,
            new Set(),
            { deque: deque.length },
        );
        if (state.vertex === targetIdx) {
            finalState = state;
            yield snap(
                `Target ${target} popped at cost ${popcount(state.mask)}; unwind predecessors.`,
                5,
                state,
                new Set(),
                { reached: true },
            );
            break;
        }
        yield snap(`Scan outgoing edges of ${labels[state.vertex]}.`, 3, state);
        for (const edge of adjacency[state.vertex] ?? []) {
            const nextMask = state.mask | (1 << edge.color);
            const cost = popcount(state.mask) + (nextMask === state.mask ? 0 : 1);
            const nextKey = keyOf(edge.to, nextMask);
            if (cost < (dist.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
                dist.set(nextKey, cost);
                prev.set(nextKey, { vertex: state.vertex, mask: state.mask });
                if (nextMask === state.mask) deque.unshift({ vertex: edge.to, mask: nextMask });
                else deque.push({ vertex: edge.to, mask: nextMask });
                yield snap(
                    `Relax ${labels[state.vertex]} → ${labels[edge.to]} (${edge.colorName}): cost ${cost}, ${nextMask === state.mask ? "color already used" : "new color"}.`,
                    4,
                    { vertex: edge.to, mask: nextMask },
                    new Set(),
                    { relaxed: labels[edge.to] as string },
                );
            }
        }
    }

    let path = "";
    let colors = -1;
    const pathEdges = new Set<number>();
    if (finalState) {
        const states: Array<{ vertex: number; mask: number }> = [];
        let cursor: { vertex: number; mask: number } | undefined = finalState;
        while (cursor) {
            states.unshift(cursor);
            cursor = prev.get(keyOf(cursor.vertex, cursor.mask));
        }
        const vertices = states.map((state) => labels[state.vertex]);
        for (let i = 0; i + 1 < states.length; i += 1) {
            const from = (states[i] as { vertex: number }).vertex;
            const to = (states[i + 1] as { vertex: number }).vertex;
            const edgeId = edgeList.findIndex((edge) => edge.from === from && edge.to === to);
            if (edgeId >= 0) pathEdges.add(edgeId);
        }
        path = vertices.join("→");
        colors = popcount(finalState.mask);
    }

    yield snap(
        finalState
            ? `Done: ${path} uses ${colors} distinct color(s).`
            : `Done: ${target} is unreachable from ${start}.`,
        6,
        finalState ?? current,
        pathEdges,
        { path, colors, final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Counting distinct colors is not additive edge by edge, but it becomes additive once the state remembers which colors are already used: an edge of a known color adds 0, a new color adds 1. 0-1 BFS then explores these states in nondecreasing cost with a deque instead of a heap.",
        invariants: [
            "The deque holds states in nondecreasing cost.",
            "A state's cost equals the popcount of its color set.",
            "Relaxing an edge of a used color keeps the state cost unchanged.",
        ],
        correctness:
            "Every path corresponds to a walk through states, and its color count is exactly the number of times a new color was added, which is the popcount of the final set. 0-1 BFS processes states in nondecreasing cost because front insertions preserve order for 0-weight edges and back insertions add exactly 1. Hence the first target state popped has minimum color count.",
        complexityRationale:
            "There are V * 2^C states and each edge is relaxed once per state, so time is O(2^C (V + E)) and space is O(2^C V) for distances and predecessors.",
        uses: [
            "Network routing where each label is a provider or technology",
            "Multimodal trips minimizing the number of distinct modes",
            "Attribution and dependency paths with few distinct sources",
        ],
        references: [
            "Broder, Karlin, and Raghavan, On the Service Time of a Minimum Label Path, 1994",
            "Carr and Oudot, Minimum Label Path is Hard, 2014",
        ],
        workedExample:
            "From A, edges A-B (red) and A-C (blue) give states ({red}) and ({blue}) at cost 1. Reaching E through B adds yellow for cost 2, while A-C-D-E would add red then green for cost 3. The optimum is 2.",
    },
    id: "minimum-color-path",
    name: "Minimum Color Path",
    category: "shortest-path",
    complexity: { time: "O(2^C (V + E))", space: "O(2^C V)" },
    defaultInput: {
        graph: {
            A: [
                ["B", "red"],
                ["C", "blue"],
            ],
            B: [
                ["C", "green"],
                ["D", "blue"],
                ["E", "yellow"],
            ],
            C: [
                ["D", "red"],
                ["E", "yellow"],
            ],
            D: [["E", "green"]],
            E: [],
        },
        start: "A",
        target: "E",
    },
    visualType: "graph",
    run,
    pseudocode: [
        "assign a color to each edge; a state is (vertex, set of colors used)",
        "start from (s, empty set) with cost 0",
        "repeatedly pop the state with the fewest colors",
        "for each edge u-v of color c: next set ← used ∪ {c}",
        "if the next state is unvisited or cheaper: record it and its predecessor",
        "stop when t is popped; unwind predecessors to get the path",
        "done: the path uses the minimum number of distinct colors",
    ],
};

export default module;
