/**
 * birkhoff-von-neumann-decomposition.ts – Birkhoff–von Neumann Decomposition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every doubly stochastic matrix – a nonnegative square matrix whose rows and
 * columns each sum to 1 – is a convex combination of permutation matrices.
 * This is the Birkhoff–von Neumann theorem, and it is the matrix form of the
 * statement that a regular bipartite graph has a perfect matching.
 *
 * The constructive proof is a greedy algorithm:
 *
 *   1. The positive entries of the matrix form the support of a bipartite
 *      graph between rows and columns.
 *   2. Hall's condition guarantees a perfect matching in that support.
 *   3. Let λ be the smallest entry on the matching. Subtracting λ from every
 *      matched entry leaves a nonnegative matrix and produces one term
 *      λ · P, where P is the matching's permutation matrix.
 *   4. Repeat on the remainder. Each round zeroes at least one entry, so the
 *      process stops after at most n² rounds.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n³) per round with augmenting-path matching, O(n⁵) total bound
 *   Space: O(n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Positive support cells are shown as VISITED while the support is built.
 *   - The perfect matching is COMPARING (yellow).
 *   - The recorded permutation term is SORTED (green).
 *   - Cells just reduced by λ are ACTIVE (blue).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The weights are nonnegative and sum to 1.
 *   - Each term is an actual permutation matrix, not just any 0/1 matrix.
 *   - The decomposition is not unique; greedy matching makes it deterministic.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const EPS = 1e-9;

function formatValue(value: number): string {
    return Math.abs(value) < EPS ? "0" : value.toFixed(2);
}

/**
 * The Birkhoff–von Neumann generator.
 *
 * @param input `{ matrix }` – a square nonnegative matrix (doubly stochastic
 *        for the theorem to apply).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { matrix?: number[][] } | null) ?? {};
    const given = task.matrix ?? [
        [0.5, 0.5, 0],
        [0.5, 0, 0.5],
        [0, 0.5, 0.5],
    ];
    const n = given.length;
    const A: number[][] = given.map((row) =>
        Array.from({ length: n }, (_, col) => Math.max(0, row[col] ?? 0)),
    );

    let step = 0;
    let remainingMass = A.reduce((sum, row) => sum + row.reduce((s, x) => s + x, 0), 0);
    const terms: Array<{ columns: number[]; weight: number }> = [];

    const makeCells = (states: Map<string, EntityState>): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < n; row += 1) {
            for (let col = 0; col < n; col += 1) {
                const id = `cell-${row}-${col}`;
                cells.push({
                    id,
                    type: "cell",
                    label: formatValue(A[row]?.[col] ?? 0),
                    value: A[row]?.[col] ?? 0,
                    state: states.get(id) ?? "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return cells;
    };

    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const current = step;
        step += 1;
        return {
            stepNumber: current,
            entities: makeCells(states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "matrix",
            meta: {
                terms: terms.length,
                remainingMass: Number(remainingMass.toFixed(6)),
                ...extra,
            },
        };
    };

    yield frame(`Birkhoff–von Neumann on a ${n}×${n} matrix – finding weighted permutation terms.`, 0, new Map());

    // Greedy matching-subtraction loop.
    for (let round = 0; round < n * n + 1; round += 1) {
        const rowsWithMass: number[] = [];
        for (let row = 0; row < n; row += 1) {
            if ((A[row] ?? []).some((x) => x > EPS)) {
                rowsWithMass.push(row);
            }
        }
        if (rowsWithMass.length === 0) {
            break;
        }

        yield frame(
            `Round ${round + 1}: the remaining matrix still has positive mass.`,
            1,
            new Map(),
        );

        // Support of the remaining matrix.
        const supportStates = new Map<string, EntityState>();
        for (let row = 0; row < n; row += 1) {
            for (let col = 0; col < n; col += 1) {
                if ((A[row]?.[col] ?? 0) > EPS) {
                    supportStates.set(`cell-${row}-${col}`, "visited");
                }
            }
        }
        yield frame(
            "Build the bipartite support graph: row i is joined to column j when A[i][j] > 0.",
            2,
            supportStates,
        );

        // Perfect matching covering every row with positive degree (Kuhn).
        const matchColumn = new Array<number>(n).fill(-1);
        const augment = (row: number, seen: boolean[]): boolean => {
            for (let col = 0; col < n; col += 1) {
                if ((A[row]?.[col] ?? 0) <= EPS || seen[col]) {
                    continue;
                }
                seen[col] = true;
                const owner = matchColumn[col] as number;
                if (owner === -1 || augment(owner, seen)) {
                    matchColumn[col] = row;
                    return true;
                }
            }
            return false;
        };
        for (const row of rowsWithMass) {
            augment(row, new Array<boolean>(n).fill(false));
        }

        const matching: Array<[number, number]> = [];
        for (let col = 0; col < n; col += 1) {
            const row = matchColumn[col] as number;
            if (row !== -1) {
                matching.push([row, col]);
            }
        }
        matching.sort((a, b) => a[0] - b[0]);

        const matchingStates = new Map<string, EntityState>();
        for (const [row, col] of matching) {
            matchingStates.set(`cell-${row}-${col}`, "comparing");
        }
        yield frame(
            `A perfect matching covers every row with positive mass: ${matching
                .map(([row, col]) => `(${row},${col})`)
                .join(" ")}.`,
            3,
            matchingStates,
        );

        if (matching.length !== rowsWithMass.length) {
            yield frame(
                "No perfect matching in the support – the matrix is not decomposable; stopping.",
                6,
                new Map(),
            );
            break;
        }

        // λ is the smallest entry on the matching.
        let lambda = Infinity;
        for (const [row, col] of matching) {
            lambda = Math.min(lambda, A[row]?.[col] ?? 0);
        }
        if (!Number.isFinite(lambda) || lambda <= EPS) {
            break;
        }
        yield frame(`λ = ${formatValue(lambda)} is the smallest matched entry.`, 4, matchingStates);

        // Record the term.
        const columns = new Array<number>(n).fill(0);
        for (const [row, col] of matching) {
            columns[row] = col;
        }
        terms.push({ columns, weight: lambda });
        remainingMass = Math.max(0, remainingMass - lambda * matching.length);

        const recordedStates = new Map<string, EntityState>();
        for (const [row, col] of matching) {
            recordedStates.set(`cell-${row}-${col}`, "sorted");
        }
        yield frame(
            `Record term ${terms.length}: ${formatValue(lambda)} × permutation [${columns.join(", ")}].`,
            5,
            recordedStates,
        );

        // Subtract λ from every matched entry.
        for (const [row, col] of matching) {
            const next = (A[row]?.[col] ?? 0) - lambda;
            if (row < n && col < n) {
                (A[row] as number[])[col] = next < EPS ? 0 : next;
            }
        }
        const reducedStates = new Map<string, EntityState>();
        for (const [row, col] of matching) {
            reducedStates.set(`cell-${row}-${col}`, "active");
        }
        yield frame(
            `Subtract λ from each matched entry – one more permutation term removed.`,
            6,
            reducedStates,
        );
    }

    const finalStates = new Map<string, EntityState>();
    for (let row = 0; row < n; row += 1) {
        for (let col = 0; col < n; col += 1) {
            if ((A[row]?.[col] ?? 0) > EPS) {
                finalStates.set(`cell-${row}-${col}`, "error");
            }
        }
    }
    yield frame(
        `Done: ${terms.length} permutation term(s), weights sum to ${formatValue(
            terms.reduce((sum, term) => sum + term.weight, 0),
        )}.`,
        7,
        finalStates,
        { decomposition: terms.map((term) => ({ columns: term.columns, weight: term.weight })) },
    );
}

/** The Birkhoff–von Neumann module, registered with the engine. */
const module: AlgorithmModule = {
    id: "birkhoff-von-neumann-decomposition",
    name: "Birkhoff–von Neumann Decomposition",
    category: "flow",
    complexity: { time: "O(n⁵)", space: "O(n²)" },
    defaultInput: {
        matrix: [
            [0.5, 0.5, 0],
            [0.5, 0, 0.5],
            [0, 0.5, 0.5],
        ],
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "copy the nonnegative matrix A; decomposition ← empty",
        "while A has a positive entry",
        "build the bipartite support graph row i ~ column j when A[i][j] > 0",
        "find a perfect matching M covering every row with positive degree",
        "λ ← smallest entry of A on the matching M",
        "record the permutation term λ · M",
        "subtract λ from every matched entry",
        "done: sum of weighted permutation matrices equals the input",
    ],
    education: {
        intuition:
            "A doubly stochastic matrix describes a random process that preserves total mass: every row and every column sends out exactly one unit. A permutation matrix is the extreme case, where all mass moves along one perfect matching. The theorem says every such process is a weighted average of deterministic matchings, and the greedy algorithm finds them by repeatedly peeling off the smallest matched entry.",
        invariants: [
            "The remaining matrix stays nonnegative after each subtraction.",
            "Each recorded term is λ times a genuine permutation matrix.",
            "The total remaining mass decreases by λ · n each round.",
        ],
        correctness:
            "The support of a doubly stochastic matrix satisfies Hall's condition, so a perfect matching over the rows with positive mass always exists. Subtracting λ from the matched entries keeps the matrix nonnegative and zeroes at least one entry. By induction the recorded terms plus the remainder reconstruct the original matrix. The remainder eventually becomes zero, so the sum of the recorded terms equals the input exactly.",
        complexityRationale:
            "Each round performs one bipartite matching in O(n³) with augmenting paths and updates O(n) entries. At most n² rounds can run, giving an O(n⁵) bound in this straightforward implementation. Storing the matrix and the terms takes O(n²) space.",
        uses: [
            "Decomposing doubly stochastic matrices in probability and statistics",
            "Scheduling and load balancing where rows and columns are resources",
            "Proving structural facts about regular bipartite graphs",
        ],
        references: [
            "Birkhoff, Tres observaciones sobre el algebra lineal (1946)",
            "von Neumann, A certain zero-sum two-person game equivalent to the optimal assignment problem (1953)",
            "Schrijver, Combinatorial Optimization, bipartite matching chapter",
        ],
        workedExample:
            "The 3×3 matrix with rows (0.5,0.5,0), (0.5,0,0.5), (0,0.5,0.5) matches (0,0), (1,2), (2,1) with λ = 0.5. The remainder has rows (0,0.5,0), (0.5,0,0), (0,0,0.5), which matches (0,1), (1,0), (2,2) with λ = 0.5. So the matrix is 0.5 times one permutation plus 0.5 times another.",
    },
};

export default module;
