/**
 * k-svd-dictionary-learning.ts - K-SVD Dictionary Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * K-SVD learns a small overcomplete dictionary that sparsely represents a set
 * of signals. Each round alternates two phases. Sparse coding uses orthogonal
 * matching pursuit to pick the best atoms and least-squares coefficients for
 * every signal. The dictionary update then revises one atom at a time: it
 * collects the residual of the signals that use that atom, replaces the atom
 * with the leading singular vector of those residuals, and refreshes the
 * matching coefficients. The reconstruction error never increases.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * atoms * signals * sparsity^2)
 *   Space: O(atoms * signals + signals * dimensions)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Signals and atoms are nodes in the two-dimensional feature plane.
 *   - An edge joins each signal to the atom it currently uses, labeled with
 *     the coefficient.
 *   - The atom under revision and the signal being coded are highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Vector = number[];

interface SparseResult {
    support: number[];
    coefficients: number[];
}

function dot(a: Vector, b: Vector): number {
    return a.reduce((acc, value, index) => acc + value * (b[index] ?? 0), 0);
}

function norm(a: Vector): number {
    return Math.sqrt(dot(a, a));
}

/** Solve A x = b by Gauss-Jordan elimination with partial pivoting. */
function solve(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = swap;
        const diag = a[col]?.[col] ?? 1;
        for (let j = col; j <= n; j += 1) {
            const row = a[col] as number[];
            row[j] = (row[j] ?? 0) / diag;
        }
        for (let row = 0; row < n; row += 1) {
            if (row === col) {
                continue;
            }
            const factor = a[row]?.[col] ?? 0;
            if (factor === 0) {
                continue;
            }
            for (let j = col; j <= n; j += 1) {
                const target = a[row] as number[];
                target[j] = (target[j] ?? 0) - factor * (a[col]?.[j] ?? 0);
            }
        }
    }
    return a.map((row) => row[n] ?? 0);
}

/** Orthogonal matching pursuit for one signal. */
function omp(signal: Vector, dictionary: Vector[][], sparsity: number): SparseResult {
    const support: number[] = [];
    let residual: Vector = [...signal];
    for (let round = 0; round < sparsity; round += 1) {
        let best = -1;
        let bestValue = -1;
        dictionary.forEach((atom, index) => {
            if (support.includes(index)) {
                return;
            }
            const correlation = Math.abs(dot(atom, residual));
            if (correlation > bestValue + 1e-12) {
                bestValue = correlation;
                best = index;
            }
        });
        if (best < 0) {
            break;
        }
        support.push(best);
        const gram = support.map((a) => support.map((b) => dot(dictionary[a] ?? [], dictionary[b] ?? [])));
        const rhs = support.map((a) => dot(dictionary[a] ?? [], signal));
        const coefficients = solve(gram, rhs);
        residual = signal.map((value, dimension) => {
            const fitted = support.reduce(
                (acc, atomIndex, k) => acc + (coefficients[k] ?? 0) * (dictionary[atomIndex]?.[dimension] ?? 0),
                0,
            );
            return value - fitted;
        });
    }
    const gram = support.map((a) => support.map((b) => dot(dictionary[a] ?? [], dictionary[b] ?? [])));
    const rhs = support.map((a) => dot(dictionary[a] ?? [], signal));
    return { support, coefficients: support.length > 0 ? solve(gram, rhs) : [] };
}

/** Squared reconstruction error for the current dictionary and codes. */
function reconstructionError(signals: Vector[], dictionary: Vector[][], codes: number[][]): number {
    let total = 0;
    signals.forEach((signal, index) => {
        for (let dimension = 0; dimension < signal.length; dimension += 1) {
            let fitted = 0;
            dictionary.forEach((atom, atomIndex) => {
                fitted += (codes[atomIndex]?.[index] ?? 0) * (atom[dimension] ?? 0);
            });
            const difference = (signal[dimension] ?? 0) - fitted;
            total += difference * difference;
        }
    });
    return total;
}

/** Build signal and atom nodes with assignment edges. */
function makeEntities(
    signals: Vector[],
    dictionary: Vector[][],
    support: number[],
    codes: number[][],
    activeSignal: number,
    activeAtom: number,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = signals.map((signal, index) => {
        let state: EntityState = "visited";
        if (index === activeSignal) {
            state = "comparing";
        } else if (activeAtom >= 0 && support[index] === activeAtom) {
            state = "highlight";
        }
        return {
            id: `signal-${index}`,
            type: "node" as const,
            label: `y${index + 1}`,
            value: [signal[0] ?? 0, signal[1] ?? 0],
            state,
            x: signal[0] ?? 0,
            y: signal[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { index, atom: support[index] ?? -1 },
        };
    });
    dictionary.forEach((atom, index) => {
        entities.push({
            id: `atom-${index}`,
            type: "node",
            label: `d${index + 1}`,
            value: [atom[0] ?? 0, atom[1] ?? 0],
            state: index === activeAtom ? "pivot" : "idle",
            x: atom[0] ?? 0,
            y: atom[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { index },
        });
    });
    const edges: VisualEdge[] = [];
    signals.forEach((_signal, index) => {
        const atomIndex = support[index] ?? -1;
        if (atomIndex < 0) {
            return;
        }
        edges.push({
            id: `edge-${index}-${atomIndex}`,
            sourceId: `signal-${index}`,
            targetId: `atom-${atomIndex}`,
            label: (codes[atomIndex]?.[index] ?? 0).toFixed(2),
            state: atomIndex === activeAtom ? "path" : "idle",
            directed: true,
        });
    });
    return { entities, edges };
}

/** The K-SVD generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { signals?: Vector[]; atoms?: number; sparsity?: number; iterations?: number } | null
    ) ?? {};
    const signals =
        Array.isArray(task.signals) && task.signals.length > 0
            ? task.signals.filter((signal): signal is Vector => Array.isArray(signal) && signal.length >= 2)
            : [
                  [1, 0.2],
                  [0.8, 0.4],
                  [0.1, 1],
                  [0.3, 0.9],
              ];
    const data = signals.length > 0 ? signals : [[1, 0.2], [0.8, 0.4], [0.1, 1], [0.3, 0.9]];
    const dimensions = Math.max(...data.map((signal) => signal.length));
    const atomCount = Math.max(
        1,
        Math.min(typeof task.atoms === "number" ? Math.floor(task.atoms) : 2, Math.max(1, data.length)),
    );
    const sparsity = Math.max(
        1,
        Math.min(typeof task.sparsity === "number" ? Math.floor(task.sparsity) : 1, atomCount),
    );
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.min(10, Math.floor(task.iterations))) : 3;

    const dictionary: Vector[][] = Array.from({ length: atomCount }, (_unused, index) => {
        const angle = (index * Math.PI) / atomCount;
        const atom = new Array<number>(dimensions).fill(0);
        atom[0] = Math.cos(angle);
        if (dimensions > 1) {
            atom[1] = Math.sin(angle);
        }
        const length = norm(atom) || 1;
        return atom.map((value) => value / length);
    });
    const codes: number[][] = Array.from({ length: atomCount }, () => new Array<number>(data.length).fill(0));
    const support: number[] = new Array<number>(data.length).fill(-1);

    let step = 0;
    const emit = (
        line: number,
        description: string,
        activeSignal: number,
        activeAtom: number,
        iteration: number,
        phase: string,
        extra: Record<string, number | string> = {},
    ): VisualFrame => {
        const scene = makeEntities(data, dictionary, support, codes, activeSignal, activeAtom);
        return {
            stepNumber: step,
            entities: scene.entities,
            edges: scene.edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                iteration,
                phase,
                dictionary: dictionary.map((atom) => [...atom]),
                codes: codes.map((row) => [...row]),
                support: [...support],
                error: reconstructionError(data, dictionary, codes),
                ...extra,
            },
        };
    };

    yield emit(
        0,
        `Initialize ${atomCount} normalized atoms in ${dimensions} dimensions and set sparsity K = ${sparsity}.`,
        -1,
        -1,
        0,
        "init",
    );
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield emit(1, `Iteration ${iteration}: alternate sparse coding and dictionary update.`, -1, -1, iteration, "iterate");
        step += 1;

        for (let index = 0; index < data.length; index += 1) {
            const signal = data[index] ?? [];
            const correlations = dictionary.map((atom) => Math.abs(dot(atom, signal)));
            yield emit(
                2,
                `Signal ${index + 1}: correlations ${correlations.map((value) => value.toFixed(3)).join(", ")}.`,
                index,
                -1,
                iteration,
                "correlate",
                { signal: index },
            );
            step += 1;

            const result = omp(signal, dictionary, sparsity);
            support[index] = result.support[0] ?? -1;
            codes.forEach((row) => {
                row[index] = 0;
            });
            result.support.forEach((atomIndex, k) => {
                const row = codes[atomIndex];
                if (row) {
                    row[index] = result.coefficients[k] ?? 0;
                }
            });
            yield emit(
                3,
                `Signal ${index + 1}: support {${result.support.map((atomIndex) => atomIndex + 1).join(", ")}} with coefficients ${result.coefficients.map((value) => value.toFixed(3)).join(", ")}.`,
                index,
                -1,
                iteration,
                "least-squares",
                { signal: index },
            );
            step += 1;
        }

        for (let atomIndex = 0; atomIndex < atomCount; atomIndex += 1) {
            const used = data
                .map((_signal, index) => index)
                .filter((index) => codes[atomIndex]?.[index] !== undefined && (codes[atomIndex]?.[index] ?? 0) !== 0);
            yield emit(
                4,
                `Atom ${atomIndex + 1}: ${used.length} signals currently use it.`,
                -1,
                atomIndex,
                iteration,
                "atom-start",
                { atom: atomIndex },
            );
            step += 1;

            if (used.length === 0) {
                continue;
            }

            const residuals = used.map((index) => {
                const signal = data[index] ?? [];
                return signal.map((value, dimension) => {
                    let fitted = 0;
                    dictionary.forEach((atom, other) => {
                        if (other !== atomIndex) {
                            fitted += (codes[other]?.[index] ?? 0) * (atom[dimension] ?? 0);
                        }
                    });
                    return value - fitted;
                });
            });

            yield emit(
                5,
                `Form the residual of those ${used.length} signals after removing every other atom's contribution.`,
                -1,
                atomIndex,
                iteration,
                "residual",
                { atom: atomIndex },
            );
            step += 1;

            const gram: number[][] = Array.from({ length: dimensions }, () => new Array<number>(dimensions).fill(0));
            residuals.forEach((residual) => {
                for (let r = 0; r < dimensions; r += 1) {
                    for (let c = 0; c < dimensions; c += 1) {
                        const row = gram[r] as number[];
                        row[c] = (row[c] ?? 0) + (residual[r] ?? 0) * (residual[c] ?? 0);
                    }
                }
            });
            let direction: Vector = [...(dictionary[atomIndex] ?? new Array<number>(dimensions).fill(0).map((_v, i) => (i === 0 ? 1 : 0)))];
            for (let power = 0; power < 30; power += 1) {
                const next = gram.map((row) =>
                    row.reduce((acc, value, column) => acc + value * (direction[column] ?? 0), 0),
                );
                const length = norm(next);
                if (length < 1e-12) {
                    break;
                }
                direction = next.map((value) => value / length);
            }
            const currentAtom = dictionary[atomIndex];
            if (currentAtom) {
                direction.forEach((value, dimension) => {
                    currentAtom[dimension] = value;
                });
            }
            yield emit(
                6,
                `Replace atom ${atomIndex + 1} with the leading singular vector of the residual matrix.`,
                -1,
                atomIndex,
                iteration,
                "svd",
                { atom: atomIndex },
            );
            step += 1;

            used.forEach((index, k) => {
                const residual = residuals[k] ?? [];
                const row = codes[atomIndex];
                if (row) {
                    row[index] = dot(direction, residual);
                }
            });
            yield emit(
                7,
                `Refresh the coefficients of the ${used.length} signals against the new atom.`,
                -1,
                atomIndex,
                iteration,
                "coefficients",
                { atom: atomIndex },
            );
            step += 1;
        }
    }

    yield emit(8, `Done: reconstruction error ${reconstructionError(data, dictionary, codes).toFixed(5)}.`, -1, -1, iterations, "done");
}

/** The K-SVD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A good dictionary contains a few reusable patterns, and every signal is a short combination of them. K-SVD alternates the two halves of that idea: encode each signal with a greedy sparse solver, then improve one dictionary atom at a time by looking at what the other atoms failed to explain. The leading singular vector of the leftover residuals is the best replacement atom, and the matching coefficients follow from a projection.",
        invariants: [
            "Every dictionary atom stays unit length after each update.",
            "Sparse codes have at most K nonzeros per signal.",
            "The reconstruction error does not increase from one iteration to the next.",
        ],
        correctness:
            "Orthogonal matching pursuit greedily adds the atom most correlated with the residual and then re-solves least squares on the chosen support, so its residual is orthogonal to that support. For the dictionary step, fixing all other atoms and codes turns the objective into a rank-one approximation of the residual matrix, whose minimizer is its leading singular pair by the Eckart-Young theorem. Updating the atom and its coefficients with that pair can only decrease the total squared error, so the objective is monotone and bounded below by zero.",
        complexityRationale:
            "Sparse coding solves a K by K system per signal and atom selection scans the dictionary, costing O(K^2 + atoms * dimensions) per signal. The dictionary step forms residuals in O(signals * atoms * dimensions) and runs a fixed number of power iterations on a 2 by 2 Gram matrix per atom. The dominant term is O(iterations * atoms * signals * K^2), and the codes plus dictionary need O(atoms * signals + atoms * dimensions) space.",
        uses: [
            "Image denoising and inpainting",
            "Compression and feature extraction from patches",
            "Magnetic resonance imaging reconstruction",
        ],
        references: [
            "Aharon, Elad, and Bruckstein, K-SVD: An Algorithm for Designing Overcomplete Dictionaries for Sparse Representation, IEEE Transactions on Signal Processing, 2006",
            "Mallat and Zhang, Matching Pursuits with Time-Frequency Dictionaries, IEEE Transactions on Signal Processing, 1993",
        ],
        workedExample:
            "Two signals near the first axis and two near the second axis, with atoms d1 = (1, 0) and d2 = (0, 1), get one-sparse codes on the matching atom. After a few K-SVD rounds each atom tilts toward the mean direction of its assigned signals and the reconstruction error falls toward the spread within each pair.",
    },
    id: "k-svd-dictionary-learning",
    name: "K-SVD Dictionary Learning",
    category: "ml-ai",
    complexity: { time: "O(iterations * atoms * signals * sparsity^2)", space: "O(atoms * signals + atoms * dimensions)" },
    defaultInput: {
        signals: [
            [1, 0.2],
            [0.8, 0.4],
            [0.1, 1],
            [0.3, 0.9],
        ],
        atoms: 2,
        sparsity: 1,
        iterations: 3,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize the dictionary with normalized atoms and set the sparsity K",
        "for each iteration",
        "for each signal, find its K best atoms by correlation",
        "solve least squares for the coefficients on that support",
        "for each atom in the dictionary",
        "gather the signals that use the atom and form their residual",
        "replace the atom with the top singular vector of that residual",
        "update the coefficients of those signals to the new atom's projections",
        "done: report the dictionary and the reconstruction error",
    ],
};

export default module;
