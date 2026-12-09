/**
 * lights-out-gf2.ts – Lights Out Solved by Gaussian Elimination over GF(2)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lights Out is played on a graph whose vertices are lights, each either on or
 * off. Pressing a vertex toggles it together with all of its neighbors.
 * Pressing twice cancels, so a solution is a 0/1 vector p with
 *
 *   for every vertex v:  XOR of p[u] over u in {v} ∪ N(v)  =  lit(v)
 *
 * That is a linear system A·p = b over the field with two elements. Gaussian
 * elimination decides consistency, finds the rank, and produces one solution
 * by setting free variables to zero. The number of solutions is 2^(n − rank).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) with bitmask rows, O(n^2 · wordsize) in practice
 *   Space: O(n) for the augmented matrix and the pivot table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Lit vertices are ORANGE (active).
 *   - The pivot vertex is YELLOW (comparing).
 *   - Vertices to press in the final solution are PURPLE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - If a solution exists, pressing it turns every light off.
 *   - The solution set is an affine space of size 2^(n − rank).
 *   - The all-off position is always solvable by pressing nothing.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]>; lit?: string[] } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C", "E"],
        C: ["B", "F"],
        D: ["A", "E", "G"],
        E: ["B", "D", "F", "H"],
        F: ["C", "E", "I"],
        G: ["D", "H"],
        H: ["E", "G", "I"],
        I: ["F", "H"],
    };
    const litLabels = task.lit ?? ["A", "E", "F", "H"];
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(adjacency);

    const neighborMask = labels.map((label) => {
        let mask = 0;
        for (const neighbor of adjacency[label] ?? []) {
            const j = index.get(neighbor);
            if (j !== undefined) {
                mask |= 1 << j;
            }
        }
        return mask;
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if ((neighborMask[i] as number) & (1 << j)) {
                neighborMask[j] = (neighborMask[j] as number) | (1 << i);
            }
        }
    }
    const effect = labels.map((_, i) => (1 << i) | (neighborMask[i] as number));

    let litMask = 0;
    const unknownLit: string[] = [];
    for (const label of litLabels) {
        const i = index.get(label);
        if (i === undefined) {
            unknownLit.push(label);
        } else {
            litMask |= 1 << i;
        }
    }

    const maskLabels = (mask: number): string[] => labels.filter((_, i) => (mask >> i) & 1);

    let step = 0;
    const snap = (
        description: string,
        line: number,
        options: {
            lit?: number;
            pivot?: number;
            glow?: number;
            pressed?: number;
            finished?: boolean;
            meta?: Record<string, number | string | boolean>;
        } = {},
    ): VisualFrame => {
        const lit = options.lit ?? litMask;
        const pivot = options.pivot ?? -1;
        const glow = options.glow ?? 0;
        const pressed = options.pressed ?? 0;
        const entities = nodes.map((node, i) => {
            let state = node.state;
            if (options.finished) {
                state = "sorted";
            } else if ((pressed >> i) & 1) {
                state = "highlight";
            } else if (i === pivot) {
                state = "comparing";
            } else if ((glow >> i) & 1) {
                state = "highlight";
            } else if ((lit >> i) & 1) {
                state = "active";
            } else {
                state = "unvisited";
            }
            return { ...node, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: edges.map((edge) => ({ ...edge })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: options.meta ?? {},
        };
    };

    yield snap(
        `Read ${n} lights; ${maskLabels(litMask).join(", ") || "none"} are on${
            unknownLit.length > 0 ? ` (ignored ${unknownLit.join(", ")})` : ""
        }.`,
        0,
    );

    for (let i = 0; i < n; i += 1) {
        yield snap(
            `Pressing ${labels[i]} toggles ${maskLabels(effect[i] as number).join(", ")}.`,
            1,
            { pivot: i, glow: effect[i] as number },
        );
    }

    const matrix = new Array<number>(n).fill(0);
    for (let v = 0; v < n; v += 1) {
        const rhs = (litMask >> v) & 1;
        matrix[v] = (effect[v] as number) | (rhs << n);
        yield snap(
            `Equation for ${labels[v]}: ${maskLabels(effect[v] as number)
                .map((label) => `p_${label}`)
                .join(" ⊕ ")} = ${rhs}.`,
            2,
            { pivot: v, meta: { equation: `${maskLabels(effect[v] as number).join("+")}=${rhs}` } },
        );
    }

    const where = new Array<number>(n).fill(-1);
    let rank = 0;
    for (let col = 0; col < n && rank < n; col += 1) {
        let selected = -1;
        for (let row = rank; row < n; row += 1) {
            if (((matrix[row] as number) >> col) & 1) {
                selected = row;
                break;
            }
        }
        if (selected === -1) {
            continue;
        }
        const temp = matrix[rank] as number;
        matrix[rank] = matrix[selected] as number;
        matrix[selected] = temp;
        for (let row = 0; row < n; row += 1) {
            if (row !== rank && ((matrix[row] as number) >> col) & 1) {
                matrix[row] = (matrix[row] as number) ^ (matrix[rank] as number);
            }
        }
        where[col] = rank;
        rank += 1;
        yield snap(
            `Pivot on p_${labels[col]} at row ${rank - 1} and clear it from every other row.`,
            3,
            { pivot: col, meta: { rank } },
        );
    }

    let inconsistent = false;
    for (let row = 0; row < n; row += 1) {
        if (
            ((matrix[row] as number) & ((1 << n) - 1)) === 0 &&
            ((matrix[row] as number) >> n) & 1
        ) {
            inconsistent = true;
        }
    }
    yield snap(
        inconsistent
            ? "A row reads 0 = 1, so the puzzle has no solution."
            : "No row reads 0 = 1, so the system is consistent.",
        4,
        { meta: { consistent: !inconsistent, rank } },
    );

    if (inconsistent) {
        yield snap("Done – no set of presses turns every light off.", 6, {
            meta: { consistent: false, presses: "", solutions: 0 },
        });
        return;
    }

    const presses = new Array<number>(n).fill(0);
    let pressedMask = 0;
    for (let col = 0; col < n; col += 1) {
        const row = where[col] as number;
        if (row === -1) {
            yield snap(`p_${labels[col]} is free: set it to 0.`, 5, {
                meta: { variable: labels[col] ?? "", value: 0 },
            });
        } else {
            const value = ((matrix[row] as number) >> n) & 1;
            presses[col] = value;
            if (value) {
                pressedMask |= 1 << col;
            }
            yield snap(`Back-substitute p_${labels[col]} = ${value}.`, 5, {
                pressed: pressedMask,
                meta: { variable: labels[col] ?? "", value },
            });
        }
    }

    let finalLit = litMask;
    for (let i = 0; i < n; i += 1) {
        if (presses[i]) {
            finalLit ^= effect[i] as number;
        }
    }
    const solutions = Math.pow(2, n - rank);
    yield snap(
        `Done – press ${maskLabels(pressedMask).join(", ") || "nothing"} to turn every light off (${solutions} solution(s)).`,
        6,
        {
            finished: finalLit === 0,
            pressed: pressedMask,
            meta: {
                consistent: true,
                rank,
                solutions,
                presses: maskLabels(pressedMask).join(","),
                finalLit: maskLabels(finalLit).join(","),
            },
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each press is a binary choice, and pressing twice does nothing, so the puzzle is a linear system over the two-element field. The equation for a light says that its final state is the XOR of the presses on itself and its neighbors. Gaussian elimination then answers three questions at once: is there a solution, how many are there, and what is one of them.",
        invariants: [
            "Pressing a vertex toggles exactly its closed neighborhood.",
            "The order of presses does not matter because XOR is commutative.",
            "Two press vectors give the same board iff their difference is in the kernel.",
        ],
        correctness:
            "The final state of light v is lit(v) XOR the XOR of p[u] over the closed neighborhood of v, so requiring all lights off gives exactly the system A·p = b. Row reduction preserves the solution set. A pivot row with zero coefficients and right-hand side 1 has no solution, and otherwise assigning zero to every free variable and back-substituting the pivot variables produces a valid p. The count follows because the solution set is a coset of the kernel, which has dimension n − rank.",
        complexityRationale:
            "There are n rows and n columns, and each pivot clears at most n rows using constant-time bit operations, so bitmask elimination is O(n^3) word operations and O(n) machine words of storage. Back-substitution is O(n).",
        uses: [
            "Puzzle solvers for Lights Out and its grid variants",
            "Solving linear systems over GF(2) in coding theory",
            "XOR constraint systems in cryptography and hardware verification",
            "Teaching Gaussian elimination without fractions",
        ],
        references: [
            "M. Anderson and T. Feil, Turning Lights Out with Linear Algebra, 1998",
            "D. Joyner, Adventures in Group Theory, 2008",
            "K. Sutner, Linear cellular automata and the Garden-of-Eden, 1989",
        ],
        workedExample:
            "On a 3×3 grid with A, E, F, H lit, pressing A toggles A, B, D and pressing E toggles E, B, D, F, H. Together B and D are toggled twice and cancel, leaving A, E, F, H switched off. Elimination finds this press set (or another representative when the kernel is nontrivial).",
    },
    id: "lights-out-gf2",
    name: "Lights Out (GF(2))",
    category: "graph",
    complexity: { time: "O(n^3 / 64)", space: "O(n)" },
    defaultInput: {
        graph: {
            A: ["B", "D"],
            B: ["A", "C", "E"],
            C: ["B", "F"],
            D: ["A", "E", "G"],
            E: ["B", "D", "F", "H"],
            F: ["C", "E", "I"],
            G: ["D", "H"],
            H: ["E", "G", "I"],
            I: ["F", "H"],
        },
        lit: ["A", "E", "F", "H"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the set of lit vertices",
        "for each vertex i, pressing i toggles i and all its neighbors",
        "write one equation per vertex: XOR of presses on i and neighbors = lit(i)",
        "eliminate the press variables with Gaussian elimination over GF(2)",
        "if any row reads 0 = 1, report that the puzzle is unsolvable",
        "set free variables to 0 and read off the other presses",
        "done: report the vertices to press",
    ],
};

export default module;
