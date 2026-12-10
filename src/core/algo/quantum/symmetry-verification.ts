/**
 * symmetry-verification.ts - Symmetry Verification Error Mitigation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Near-term quantum hardware produces noisy states, but many Hamiltonians and
 * ansatz circuits preserve a symmetry such as even parity. If both the
 * observable O and the noise commute with a symmetry S, measuring S tells us
 * which sector a shot landed in. Discarding the shots with the wrong syndrome
 * and renormalizing gives an estimate of O that is exact on the symmetric
 * sector, at the cost of throwing away some shots. This module evolves a Bell
 * state through independent bit-flip noise, projects onto the plus eigenspace
 * of Z0 Z1, and compares the verified estimate with the raw one.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^n) to apply the channel and projectors for n qubits
 *   Space: O(4^n) for the density matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A 4 by 4 grid is the two-qubit density matrix, one cell per entry.
 *   - The diagonal is highlighted when a trace is being taken.
 *   - Metadata carries the acceptance probability and both estimates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type Matrix = number[][];

/** Outer product |psi><psi| for a real amplitude vector. */
export function densityFromAmplitudes(amplitudes: number[]): Matrix {
    return amplitudes.map((row) => amplitudes.map((col) => row * col));
}

/** Matrix product for small square matrices. */
export function multiply(a: Matrix, b: Matrix): Matrix {
    const n = a.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            let sum = 0;
            for (let k = 0; k < n; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
            return sum;
        }),
    );
}

/** Index after flipping qubit q, with qubit 0 as the most significant bit. */
export function flipIndex(index: number, qubit: number, qubits: number): number {
    return index ^ (1 << (qubits - 1 - qubit));
}

/** Apply an independent bit-flip channel of strength p to one qubit. */
export function applyBitFlip(rho: Matrix, qubit: number, p: number, qubits: number): Matrix {
    const n = rho.length;
    return Array.from({ length: n }, (_, i) =>
        Array.from({ length: n }, (_, j) => {
            const flippedI = flipIndex(i, qubit, qubits);
            const flippedJ = flipIndex(j, qubit, qubits);
            return (1 - p) * (rho[i]?.[j] ?? 0) + p * (rho[flippedI]?.[flippedJ] ?? 0);
        }),
    );
}

/** Project rho onto the plus eigenspace of Z0 Z1: keep even-parity indices. */
export function projectEven(rho: Matrix): Matrix {
    const mask = rho.map((_, index) =>
        index
            .toString(2)
            .split("")
            .filter((bit) => bit === "1").length %
            2 ===
        0
            ? 1
            : 0,
    );
    return rho.map((row, i) => row.map((value, j) => value * (mask[i] ?? 0) * (mask[j] ?? 0)));
}

/** Trace of a small square matrix. */
export function trace(matrix: Matrix): number {
    return matrix.reduce((sum, row, index) => sum + (row[index] ?? 0), 0);
}

/** Trace of matrix times the diagonal observable O. */
export function traceWithDiagonal(matrix: Matrix, diagonal: number[]): number {
    return matrix.reduce((sum, row, index) => sum + (row[index] ?? 0) * (diagonal[index] ?? 0), 0);
}

function makeCells(matrix: Matrix, highlightDiagonal: boolean, final: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        for (let col = 0; col < (matrix[row]?.length ?? 0); col += 1) {
            const value = matrix[row]?.[col] ?? 0;
            const state: EntityState = final
                ? row === col
                    ? "sorted"
                    : "idle"
                : highlightDiagonal && row === col
                  ? "comparing"
                  : Math.abs(value) > 5e-5
                    ? "active"
                    : "unvisited";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: Math.abs(value) < 5e-5 ? "0" : value.toFixed(4),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, diagonal: row === col },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { noise?: number } | null) ?? {};
    const p =
        typeof task.noise === "number" && Number.isFinite(task.noise)
            ? Math.max(0, Math.min(0.5, task.noise))
            : 0.1;
    const qubits = 2;
    const oDiagonal = [1, -1, -1, 1];
    const evenMask = [1, 0, 0, 1];
    const amplitude = 1 / Math.SQRT2;
    const initial = densityFromAmplitudes([amplitude, 0, 0, amplitude]);

    let noisy = applyBitFlip(initial, 0, p, qubits);
    noisy = applyBitFlip(noisy, 1, p, qubits);
    const isEven = (index: number): boolean =>
        index
            .toString(2)
            .split("")
            .filter((bit) => bit === "1").length %
            2 ===
        0;
    const evenWeight = noisy.reduce(
        (sum, row, index) => sum + (isEven(index) ? (row[index] ?? 0) : 0),
        0,
    );
    const oddWeight = 1 - evenWeight;
    const projected = projectEven(noisy);
    const acceptance = trace(projected);
    const observableOnKept = traceWithDiagonal(projected, oDiagonal);
    const verified = acceptance > 0 ? observableOnKept / acceptance : 0;
    const unverified = traceWithDiagonal(noisy, oDiagonal);
    const normalized = projected.map((row) =>
        row.map((value) => (acceptance > 0 ? value / acceptance : 0)),
    );

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        matrix: Matrix,
        highlightDiagonal: boolean,
        final: boolean,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(matrix, highlightDiagonal, final),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: 4,
                cols: 4,
                noise: p,
                acceptance,
                verified,
                unverified,
                evenWeight,
                oddWeight,
                traceProjected: acceptance,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Bell state density matrix on two qubits with qubit order |q0 q1>.`,
        initial,
        true,
        false,
        {
            phase: "init",
            matrix: initial.flat(),
            observable: oDiagonal.join(","),
        },
    );
    yield push(
        1,
        `Apply independent bit-flip noise with probability ${p} to each qubit.`,
        noisy,
        true,
        false,
        {
            phase: "noise",
            matrix: noisy.flat(),
        },
    );
    yield push(
        2,
        `Parity projector onto the plus eigenspace of Z0 Z1 has diagonal [${evenMask.join(", ")}].`,
        evenMask.map((value, i) => evenMask.map((_, j) => (i === j ? value : 0))),
        false,
        false,
        {
            phase: "projector",
            matrix: evenMask,
        },
    );
    yield push(
        3,
        `Measure parity: even sector weight ${evenWeight.toFixed(4)}, odd sector weight ${oddWeight.toFixed(4)}.`,
        noisy,
        true,
        false,
        {
            phase: "measure",
            matrix: noisy.flat(),
        },
    );
    yield push(
        4,
        `Postselect the even sector, leaving an unnormalized matrix with trace ${acceptance.toFixed(4)}.`,
        projected,
        true,
        false,
        {
            phase: "postselect",
            matrix: projected.flat(),
        },
    );
    yield push(
        5,
        `Evaluate O = Z0 Z1 on the kept matrix: trace of O times M is ${observableOnKept.toFixed(4)}.`,
        projected,
        true,
        false,
        {
            phase: "observable",
            matrix: projected.flat(),
            observableOnKept,
        },
    );
    yield push(
        6,
        `Normalize by the acceptance probability to get the verified estimate ${verified.toFixed(4)}.`,
        normalized,
        true,
        false,
        {
            phase: "normalize",
            matrix: normalized.flat(),
        },
    );
    yield push(
        7,
        `The unverified estimate is ${unverified.toFixed(4)}; verification removes the odd sector that pulls it down.`,
        normalized,
        true,
        false,
        {
            phase: "compare",
            matrix: normalized.flat(),
        },
    );
    yield push(
        8,
        `Done: verified ${verified.toFixed(4)} versus unverified ${unverified.toFixed(4)} at acceptance ${acceptance.toFixed(4)}.`,
        normalized,
        true,
        true,
        {
            phase: "done",
            matrix: normalized.flat(),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Noise pushes a state out of the sector where a symmetry says it belongs. If the observable itself respects that symmetry, the expectation on the correct sector is still trustworthy, and the wrong-sector shots only add bias. Measuring the symmetry lets us discard exactly those shots and renormalize, trading sampling cost for a cleaner estimate.",
        invariants: [
            "The parity projector is idempotent and commutes with the observable.",
            "The acceptance probability equals the even-sector population.",
            "The verified estimate is the observable expectation conditioned on the plus outcome.",
            "For a Bell state under bit-flip noise, the even sector is exactly the Bell state, so the verified Z0 Z1 estimate is one.",
        ],
        correctness:
            "Write Pi for the projector onto the plus eigenspace of S and M for Pi rho Pi. The conditional expectation of O given the plus outcome is Tr(Pi rho Pi O) / Tr(Pi rho Pi) = Tr(M O) / Tr(M), which is exactly the normalized estimate. Because Pi is a projector, tracing M gives the probability of the plus outcome. When O commutes with S, O preserves the sector, so the numerator is the true contribution of that sector and no cross terms leak in. For the Bell state affected by independent bit flips, the even-parity part is exactly the Bell state, hence Z0 Z1 has expectation one there while the raw state is pulled toward zero by the odd part.",
        complexityRationale:
            "A two-qubit density matrix has 4 by 4 entries. Applying a channel touches each entry once, and projecting, tracing, and normalizing are each a single pass over those 16 entries, so time and space are both O(4^n) for n qubits, which is O(1) for the two qubits shown.",
        uses: [
            "Error mitigation on near-term hardware with conserved quantities",
            "Postselection in quantum chemistry where particle number is fixed",
            "Benchmarking how much noise lies outside a protected sector",
        ],
        references: [
            "Bonet-Monroig, Sagastizabal, Singh, and O'Brien, Low-cost error mitigation by symmetry verification, Physical Review A 2018",
            "McArdle, Yuan, and Benjamin, Error mitigated quantum Monte Carlo, Physical Review Letters 2019",
            "Cai, Xu, and Benjamin, Mitigating coherent noise using Pauli conjugation, npj Quantum Information 2020",
        ],
        workedExample:
            "With p equal to one tenth, the even-sector weight is 0.9 squared plus 0.1 squared, about 0.82, and the odd-sector weight is about 0.18. The raw Z0 Z1 estimate is 0.64 because the odd sector contributes minus one, while the verified estimate is exactly one and costs about 18 percent of the shots.",
    },
    id: "symmetry-verification",
    name: "Symmetry Verification",
    category: "quantum",
    complexity: { time: "O(4^n)", space: "O(4^n)" },
    defaultInput: { noise: 0.1 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the state, the noise strength, and the symmetry",
        "apply the noise channel to get the density matrix",
        "build the parity projector onto the plus eigenspace",
        "measure the symmetry to get even and odd sector weights",
        "postselect the shots with the plus outcome",
        "compute the observable on the postselected state",
        "normalize the estimate by the acceptance probability",
        "compare with the unverified estimate",
        "done: report verified value, unverified value, and acceptance",
    ],
};

export default module;
