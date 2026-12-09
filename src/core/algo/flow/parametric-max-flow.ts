/**
 * parametric-max-flow.ts – Parametric Maximum Flow / Minimum Cut
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In a parametric network every edge capacity is an affine function of one
 * parameter λ: c(u,v,λ) = a(u,v) + λ·b(u,v). The maximum flow value equals the
 * minimum cut capacity, which is a concave piecewise-linear function of λ. It
 * changes slope only at finitely many breakpoints.
 *
 * This module traces that curve. It evaluates the minimum cut at λ = 0 and
 * λ = λmax, then splits any interval whose endpoint cuts have different source
 * sides by probing the midpoint. An interval that narrows below ε contains a
 * breakpoint, which is recorded together with its cut edges. With the standard
 * sign pattern (positive slopes only on arcs out of the source, nonpositive
 * slopes only on arcs into the sink) the source sides are nested, so the search
 * is a guided bisection.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(B · maxflow · log(λmax/ε)) for B breakpoints
 *   Space: O(V + E) per max-flow evaluation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes on the source side of the active cut are GREEN (visited).
 *   - Nodes on the sink side are dim (unvisited).
 *   - Edges crossing the cut are RED (error) or YELLOW while probing.
 *   - Every cut edge is relabeled with its capacity at the current λ.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - There are at most V-1 distinct minimum cuts, so the curve has few pieces.
 *   - With b = 0 everywhere the curve is a single flat piece.
 *   - Each evaluation is an ordinary max-flow computation.
 */

import type { AlgorithmModule, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type ParamEdge = [string, string, number, number];

interface CutResult {
    value: number;
    side: Set<string>;
    cutEdges: number[];
}

const EPS = 1e-9;

/**
 * Compute one minimum s-t cut of the network at a fixed λ with Edmonds-Karp.
 *
 * @returns the cut value, the reachable (source) side, and the indices of the
 *          original edges that cross the cut from source side to sink side.
 */
function minCut(
    vertices: string[],
    edgeList: ParamEdge[],
    source: string,
    sink: string,
    lambda: number,
): CutResult {
    const cap = new Map<string, number>();
    const neighbor = new Map<string, string[]>();
    const link = (u: string, v: string): void => {
        const list = neighbor.get(u) ?? [];
        if (!list.includes(v)) {
            list.push(v);
        }
        neighbor.set(u, list);
        if (!cap.has(`${u}→${v}`)) {
            cap.set(`${u}→${v}`, 0);
        }
    };
    for (const [u, v, a, b] of edgeList) {
        link(u, v);
        link(v, u);
        cap.set(`${u}→${v}`, (cap.get(`${u}→${v}`) ?? 0) + Math.max(0, a + b * lambda));
    }

    let value = 0;
    for (;;) {
        const parent = new Map<string, string | null>([[source, null]]);
        const queue: string[] = [source];
        while (queue.length > 0 && !parent.has(sink)) {
            const u = queue.shift() as string;
            for (const v of neighbor.get(u) ?? []) {
                if (!parent.has(v) && (cap.get(`${u}→${v}`) ?? 0) > EPS) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!parent.has(sink)) {
            break;
        }
        let bottleneck = Infinity;
        let cursor: string | null = sink;
        while (cursor !== null && cursor !== source) {
            const prev: string | null = parent.get(cursor) ?? null;
            if (prev === null) {
                break;
            }
            bottleneck = Math.min(bottleneck, cap.get(`${prev}→${cursor}`) ?? 0);
            cursor = prev;
        }
        cursor = sink;
        while (cursor !== null && cursor !== source) {
            const prev = parent.get(cursor) as string;
            cap.set(`${prev}→${cursor}`, (cap.get(`${prev}→${cursor}`) ?? 0) - bottleneck);
            cap.set(`${cursor}→${prev}`, (cap.get(`${cursor}→${prev}`) ?? 0) + bottleneck);
            cursor = prev;
        }
        value += bottleneck;
    }

    // Source side: everything still reachable in the residual network.
    const side = new Set<string>([source]);
    const stack: string[] = [source];
    while (stack.length > 0) {
        const u = stack.pop() as string;
        for (const v of neighbor.get(u) ?? []) {
            if (!side.has(v) && (cap.get(`${u}→${v}`) ?? 0) > EPS) {
                side.add(v);
                stack.push(v);
            }
        }
    }
    const cutEdges: number[] = [];
    edgeList.forEach(([u, v], index) => {
        if (side.has(u) && !side.has(v)) {
            cutEdges.push(index);
        }
    });
    return { value, side, cutEdges };
}

/** Public helper used by the test: the minimum cut value at one λ. */
export function minCutAt(
    vertices: string[],
    edgeList: ParamEdge[],
    source: string,
    sink: string,
    lambda: number,
): number {
    return minCut(vertices, edgeList, source, sink, lambda).value;
}

function sameSide(a: Set<string>, b: Set<string>): boolean {
    if (a.size !== b.size) {
        return false;
    }
    for (const x of a) {
        if (!b.has(x)) {
            return false;
        }
    }
    return true;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            vertices?: string[];
            edges?: ParamEdge[];
            source?: string;
            sink?: string;
            lambdaMax?: number;
        } | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: ParamEdge[] = task.edges ?? [
        ["S", "A", 2, 2],
        ["S", "B", 3, 0],
        ["A", "B", 1, 0],
        ["A", "T", 4, 0],
        ["B", "T", 5, 0],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const lambdaMax = task.lambdaMax ?? 4;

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
    const edges: VisualEdge[] = edgeList.map(([u, v, a, b], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: b === 0 ? String(a) : `${a}+${b}λ`,
        state: "idle",
        directed: true,
    }));

    let step = 0;
    let probes = 0;
    const breakpoints: Array<{ lambda: number; value: number }> = [];

    const paint = (cut: CutResult, lambda: number, cutColor: "error" | "swapped" | "idle"): void => {
        for (const node of nodes) {
            const vertex = node.id.slice("node-".length);
            node.state = cut.side.has(vertex) ? "visited" : "unvisited";
        }
        for (const edge of edges) {
            edge.state = "idle";
        }
        for (const index of cut.cutEdges) {
            const edge = edges[index];
            if (edge) {
                edge.state = cutColor;
                const [, , a, b] = edgeList[index] as ParamEdge;
                edge.label = `${a + b * lambda}`;
            }
        }
    };

    const snap = (
        description: string,
        line: number,
        lambda: number,
        flow: number,
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            lambda,
            flow,
            breakpoints: breakpoints.length,
            probes,
        },
    });

    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Parametric flow: each capacity is a+bλ. We trace the minimum ${source}-${sink} cut for λ in [0, ${lambdaMax}].`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { lambda: 0, breakpoints: 0 },
    };
    step += 1;

    const low = minCut(vertices, edgeList, source, sink, 0);
    paint(low, 0, "error");
    yield snap(
        `λ = 0: cut value ${low.value.toFixed(2)} with source side {${[...low.side].sort().join(", ")}}.`,
        1,
        0,
        low.value,
    );
    step += 1;

    const high = minCut(vertices, edgeList, source, sink, lambdaMax);
    paint(high, lambdaMax, "error");
    yield snap(
        `λ = ${lambdaMax}: cut value ${high.value.toFixed(2)} with source side {${[...high.side].sort().join(", ")}}.`,
        1,
        lambdaMax,
        high.value,
    );
    step += 1;

    const record = (lambda: number, cut: CutResult): void => {
        const last = breakpoints[breakpoints.length - 1];
        if (!last || Math.abs(last.lambda - lambda) > 1e-6) {
            breakpoints.push({ lambda, value: cut.value });
        }
        paint(cut, lambda, "error");
        const frame = snap(
            `Recorded breakpoint λ ≈ ${lambda.toFixed(4)}: cut value ${cut.value.toFixed(2)}, cut edges {${cut.cutEdges
                .map((i) => {
                    const e = edgeList[i] as ParamEdge;
                    return `${e[0]}-${e[1]}`;
                })
                .join(", ")}}.`,
            6,
            lambda,
            cut.value,
        );
        frames.push(frame);
    };

    // Frames are buffered so the recursive walk can emit them in order.
    const frames: VisualFrame[] = [];
    const explore = (
        lo: number,
        loCut: CutResult,
        hi: number,
        hiCut: CutResult,
        depth: number,
    ): void => {
        if (sameSide(loCut.side, hiCut.side) || depth > 24) {
            return;
        }
        if (hi - lo < 1e-5) {
            const narrow = snap(
                `Interval [${lo.toFixed(4)}, ${hi.toFixed(4)}] is narrower than ε – the cut is fixed here.`,
                5,
                hi,
                hiCut.value,
            );
            narrow.entities = nodes.map((n) => ({ ...n }));
            narrow.edges = edges.map((e) => ({ ...e }));
            frames.push(narrow);
            record(hi, hiCut);
            return;
        }
        const mid = (lo + hi) / 2;
        const midCut = minCut(vertices, edgeList, source, sink, mid);
        probes += 1;
        paint(midCut, mid, "swapped");
        frames.push(
            snap(
                `Probe λ = ${mid.toFixed(3)}: cut value ${midCut.value.toFixed(2)}, source side {${[...midCut.side].sort().join(", ")}}.`,
                depth === 0 ? 2 : 3,
                mid,
                midCut.value,
            ),
        );
        paint(midCut, mid, "swapped");
        const staysLeft = sameSide(midCut.side, loCut.side);
        const staysRight = sameSide(midCut.side, hiCut.side);
        frames.push(
            snap(
                staysLeft || staysRight
                    ? `Endpoints still differ – recursing into the half that keeps the change.`
                    : `Non-nested cut at λ = ${mid.toFixed(3)} – recursing into both halves.`,
                4,
                mid,
                midCut.value,
            ),
        );
        if (staysLeft) {
            explore(mid, midCut, hi, hiCut, depth + 1);
        } else if (staysRight) {
            explore(lo, loCut, mid, midCut, depth + 1);
        } else {
            explore(lo, loCut, mid, midCut, depth + 1);
            explore(mid, midCut, hi, hiCut, depth + 1);
        }
    };

    explore(0, low, lambdaMax, high, 0);

    for (const frame of frames) {
        frame.stepNumber = step;
        yield frame;
        step += 1;
    }

    paint(high, lambdaMax, "idle");
    yield {
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description: `Done: ${breakpoints.length} breakpoint(s) found with ${probes} max-flow probes. The value curve is concave and piecewise linear.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: {
            lambda: lambdaMax,
            flow: high.value,
            breakpoints: breakpoints.length,
            probes,
            curve: breakpoints.map((b) => `${b.lambda.toFixed(3)}:${b.value}`).join(" "),
        },
    };
}

const module: AlgorithmModule = {
    id: "parametric-max-flow",
    name: "Parametric Maximum Flow",
    category: "flow",
    complexity: { time: "O(B · max-flow · log(λmax/ε))", space: "O(V + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 2, 2],
            ["S", "B", 3, 0],
            ["A", "B", 1, 0],
            ["A", "T", 4, 0],
            ["B", "T", 5, 0],
        ],
        source: "S",
        sink: "T",
        lambdaMax: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "given c(u,v,λ) = a(u,v) + λ·b(u,v) for every edge, plus s and t",
        "evaluate the minimum s-t cut at λ = 0 and at λ = λmax",
        "while an interval has two different cut source sides:",
        "probe the midpoint λ = (lo + hi) / 2 with a max-flow computation",
        "keep every half whose endpoints still differ",
        "stop when the interval is narrower than ε",
        "record the breakpoint and its cut edges",
        "report the piecewise-linear max-flow curve over [0, λmax]",
    ],
    education: {
        intuition:
            "When capacities grow with one parameter, the minimum cut changes only at finitely many λ values. Splitting the parameter axis and probing midpoints finds each change without scanning every λ.",
        invariants: [
            "Every probe returns a valid minimum cut by max-flow min-cut.",
            "For the standard sign pattern the source side of the cut is nested, so an interval with equal endpoints has no breakpoint.",
            "Between two breakpoints the same cut stays optimal and the value is linear in λ.",
        ],
        correctness:
            "The cut at λ is a minimum cut by the max-flow min-cut theorem. If the endpoint cuts of an interval differ, at least one breakpoint lies inside, so recursing on halves that still differ cannot skip a piece. When the interval is below ε the recorded cut is within ε of the true breakpoint. At most V-1 nested source sets exist, so the recursion terminates.",
        complexityRationale:
            "Each probe is one Edmonds-Karp max flow, O(V·E²). A bisection to width ε needs O(log(λmax/ε)) probes per breakpoint, and there are at most V-1 breakpoints. Residual maps and the reachability stack use O(V+E).",
        uses: [
            "Sensitivity analysis when capacities depend on a shared budget",
            "Parametric project selection and maximum closure",
            "Enumerating all minimum cuts of a graph",
        ],
        references: [
            "Gallo, Grigoriadis, and Tarjan, A Fast Parametric Maximum Flow Algorithm and Applications, SIAM J. Comput. 1989",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 26",
        ],
        workedExample:
            "With edges S-A = 2+2λ, S-B = 3, A-B = 1, A-T = 4, B-T = 5, the cut {S} costs 5+2λ while {S,A} costs 8. They cross at λ = 1.5: below it {S} is optimal, above it {S,A} wins, so the curve has one breakpoint.",
    },
};

export default module;
