/**
 * electrical-flow.ts – Electrical Flow on a Resistive Network
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Inject a current I at a source vertex and withdraw it at a sink vertex in a
 * network where each undirected edge has a conductance c. The steady state is
 * described by node potentials φ satisfying Kirchhoff's current law:
 *
 *   L φ = b
 *
 * where L is the weighted Laplacian (L[i][i] = sum of incident conductances,
 * L[i][j] = −conductance of edge i–j) and b is +I at the source, −I at the
 * sink, and 0 elsewhere. Grounding the sink (φ[sink] = 0) removes the one
 * degree of freedom and makes the system nonsingular. Once potentials are
 * known, the current on edge u–v is c · (φ[u] − φ[v]).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V³) – dense Gaussian elimination on the reduced Laplacian
 *   Space: O(V² + E) for the matrix, potentials, and edges
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The source is GREEN (sorted) and the sink is RED-ish (error is avoided,
 *     so the sink uses PIVOT).
 *   - The vertex whose pivot row is eliminated is YELLOW (comparing).
 *   - Edges carrying current are BLUE (active); the final edges are CYAN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The solution is the unique minimizer of dissipated energy.
 *   - Conductances must be positive; the graph must connect source and sink.
 *   - Electrical flow is the building block of Laplacian solvers and
 *     randomized graph algorithms.
 */

import type { AlgorithmModule, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeFlowNodes } from "./flow-util";

interface Task {
    vertices?: string[];
    edges?: Array<[string, string, number]>;
    source?: string;
    sink?: string;
    current?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const vertices = task.vertices ?? ["S", "A", "B", "T"];
    const edgeList: Array<[string, string, number]> = task.edges ?? [
        ["S", "A", 1],
        ["S", "B", 2],
        ["A", "B", 1],
        ["A", "T", 3],
        ["B", "T", 1],
    ];
    const source = task.source ?? "S";
    const sink = task.sink ?? "T";
    const current = task.current ?? 4;

    const nodes: VisualEntity[] = makeFlowNodes(vertices);
    const edges: VisualEdge[] = edgeList.map(([u, v, c], index) => ({
        id: `edge-${index}`,
        sourceId: `node-${u}`,
        targetId: `node-${v}`,
        label: String(c),
        state: "idle",
        directed: false,
    }));
    const index = new Map(vertices.map((v, i) => [v, i]));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const setN = (v: string, s: VisualEntity["state"]): void => {
        const n = byId.get(`node-${v}`);
        if (n) n.state = s;
    };
    const clr = (): void => {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
    };

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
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

    const n = vertices.length;
    const L: number[][] = Array.from({ length: n }, () => Array<number>(n).fill(0));
    for (const [u, v, c] of edgeList) {
        const i = index.get(u);
        const j = index.get(v);
        if (i === undefined || j === undefined) continue;
        L[i]![i] = (L[i]![i] ?? 0) + c;
        L[j]![j] = (L[j]![j] ?? 0) + c;
        L[i]![j] = (L[i]![j] ?? 0) - c;
        L[j]![i] = (L[j]![i] ?? 0) - c;
    }

    clr();
    setN(source, "sorted");
    setN(sink, "pivot");
    yield snap(
        `Built the ${n}×${n} weighted Laplacian from ${edgeList.length} conductance edges.`,
        0,
        { vertices: n, edges: edgeList.length },
    );

    const b: number[] = Array<number>(n).fill(0);
    const si = index.get(source);
    const ti = index.get(sink);
    if (si !== undefined) b[si] = (b[si] ?? 0) + current;
    if (ti !== undefined) b[ti] = (b[ti] ?? 0) - current;
    yield snap(
        `Injection vector b: +${current} at ${source}, −${current} at ${sink}, 0 elsewhere.`,
        1,
        { current, source, sink },
    );

    const sinkIndex = ti ?? n - 1;
    const order = Array.from({ length: n }, (_, i) => i).filter((i) => i !== sinkIndex);
    const m = order.length;
    const A: number[][] = order.map((i) => order.map((j) => L[i]![j] ?? 0));
    const x: number[] = order.map((i) => b[i] ?? 0);
    yield snap(
        `Grounded ${vertices[sinkIndex]}: deleted its row and column, leaving a ${m}×${m} system.`,
        2,
        { size: m },
    );

    let singular = false;
    for (let col = 0; col < m; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < m; r += 1) {
            if (Math.abs(A[r]![col] ?? 0) > Math.abs(A[pivot]![col] ?? 0)) pivot = r;
        }
        if (Math.abs(A[pivot]![col] ?? 0) < 1e-12) {
            singular = true;
            yield snap(`Column ${col} has no usable pivot – the network is disconnected.`, 3, {
                column: col,
                singular: true,
            });
            break;
        }
        if (pivot !== col) {
            const tmpRow = A[pivot] as number[];
            A[pivot] = A[col] as number[];
            A[col] = tmpRow;
            const tmpX = x[pivot] as number;
            x[pivot] = x[col] as number;
            x[col] = tmpX;
        }
        const pivotValue = A[col]![col] as number;
        for (let r = col + 1; r < m; r += 1) {
            const factor = (A[r]![col] ?? 0) / pivotValue;
            if (factor === 0) continue;
            for (let c = col; c < m; c += 1) {
                A[r]![c] = (A[r]![c] ?? 0) - factor * (A[col]![c] ?? 0);
            }
            x[r] = (x[r] ?? 0) - factor * (x[col] ?? 0);
        }
        const pivotVertex = vertices[order[col] as number] as string;
        clr();
        setN(source, "sorted");
        setN(sink, "pivot");
        setN(pivotVertex, "comparing");
        yield snap(
            `Eliminate column ${col} using pivot ${pivotVertex} (value ${pivotValue.toFixed(3)}).`,
            3,
            { column: col, pivot: pivotVertex },
        );
    }

    const solution: number[] = Array<number>(m).fill(0);
    if (!singular) {
        for (let r = m - 1; r >= 0; r -= 1) {
            let sum = x[r] ?? 0;
            for (let c = r + 1; c < m; c += 1) {
                sum -= (A[r]![c] ?? 0) * (solution[c] ?? 0);
            }
            const diag = A[r]![r] ?? 1;
            solution[r] = sum / diag;
        }
    }

    const phi: number[] = Array<number>(n).fill(0);
    order.forEach((vertexIndex, r) => {
        phi[vertexIndex] = solution[r] ?? 0;
    });
    phi[sinkIndex] = 0;

    clr();
    setN(source, "sorted");
    setN(sink, "pivot");
    for (const v of vertices) {
        const node = byId.get(`node-${v}`);
        if (node) node.label = `${v} φ=${(phi[index.get(v) ?? 0] ?? 0).toFixed(2)}`;
    }
    yield snap(`Back-substitution gives the potentials with φ(${vertices[sinkIndex]}) = 0.`, 4, {
        potentials: Object.fromEntries(vertices.map((v) => [v, phi[index.get(v) ?? 0] ?? 0])),
    });

    const flows: Array<[string, string, number]> = [];
    for (let e = 0; e < edgeList.length; e += 1) {
        const [u, v, c] = edgeList[e] as [string, string, number];
        const iu = index.get(u) ?? 0;
        const iv = index.get(v) ?? 0;
        const f = c * ((phi[iu] ?? 0) - (phi[iv] ?? 0));
        flows.push([u, v, f]);
        const edge = edges[e];
        if (edge) {
            edge.label = `${f.toFixed(2)} / ${c}`;
            edge.state = "active";
        }
        yield snap(
            `Edge ${u}–${v}: flow = ${c} × (${(phi[iu] ?? 0).toFixed(2)} − ${(phi[iv] ?? 0).toFixed(2)}) = ${f.toFixed(2)}.`,
            5,
            { edge: `${u}-${v}`, flow: f },
        );
    }

    const netAt: number[] = Array<number>(n).fill(0);
    for (const [u, v, f] of flows) {
        const iu = index.get(u) ?? 0;
        const iv = index.get(v) ?? 0;
        netAt[iu] = (netAt[iu] ?? 0) + f;
        netAt[iv] = (netAt[iv] ?? 0) - f;
    }
    let residual = 0;
    for (let i = 0; i < n; i += 1) {
        residual = Math.max(residual, Math.abs((netAt[i] ?? 0) - (b[i] ?? 0)));
    }

    for (const e of edges) e.state = "path";
    setN(source, "sorted");
    setN(sink, "pivot");
    yield snap(
        singular
            ? `The network is disconnected – no unique potential solution.`
            : `Potentials satisfy Kirchhoff's current law: worst node residual ${residual.toExponential(2)}.`,
        6,
        {
            residual,
            sourceOutflow: netAt[si ?? 0] ?? 0,
            potentials: Object.fromEntries(vertices.map((v) => [v, phi[index.get(v) ?? 0] ?? 0])),
            flows: flows.map(([u, v, f]) => [u, v, f] as MetaValue[]),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat the graph as a resistor network. Current spreads according to conductances, potentials settle so that no node accumulates charge, and the steady state is the solution of a weighted Laplacian linear system. Edge currents then follow Ohm's law.",
        invariants: [
            "Kirchhoff's current law holds at every node except the grounded sink.",
            "Each edge current equals conductance times the potential difference.",
            "The grounded sink has potential zero, fixing the additive constant.",
        ],
        correctness:
            "The Laplacian is symmetric positive semidefinite with null space spanned by the constant vector. Grounding one vertex removes that null space, so the reduced matrix is positive definite and the solution is unique. Substituting it into Ohm's law gives edge currents whose divergence is exactly the injection vector, which is Kirchhoff's current law.",
        complexityRationale:
            "Dense Gaussian elimination on the (V−1)×(V−1) reduced Laplacian performs O(V³) arithmetic operations. The matrix uses O(V²) storage and the edge list O(E).",
        uses: [
            "Core primitive in Laplacian solvers and spectral graph algorithms",
            "Effective resistance and random-walk computations",
            "Current distribution and heat conduction on networks",
        ],
        references: [
            "Doyle and Snell, Random Walks and Electric Networks (1984)",
            "Spielman and Teng, Spectral Sparsification of Graphs (2011)",
        ],
        workedExample:
            "For a single edge S–T with conductance 1 and I = 4, grounding T gives φ(S) = 4 and the edge current is 1 × (4 − 0) = 4, which matches the injected current.",
    },
    id: "electrical-flow",
    name: "Electrical Flow",
    category: "flow",
    complexity: { time: "O(V³)", space: "O(V² + E)" },
    defaultInput: {
        vertices: ["S", "A", "B", "T"],
        edges: [
            ["S", "A", 1],
            ["S", "B", 2],
            ["A", "B", 1],
            ["A", "T", 3],
            ["B", "T", 1],
        ],
        source: "S",
        sink: "T",
        current: 4,
    },
    visualType: "graph",
    run,
    pseudocode: [
        "build the weighted Laplacian L from the conductances",
        "set the injection vector b: +I at the source and −I at the sink",
        "ground the sink by deleting its row and column",
        "solve the reduced system L' φ' = b' by Gaussian elimination",
        "set the sink potential to zero and restore all potentials",
        "for each edge u–v: flow ← conductance × (φ[u] − φ[v])",
        "done: potentials satisfy Kirchhoff's current law at every node",
    ],
};

export default module;
