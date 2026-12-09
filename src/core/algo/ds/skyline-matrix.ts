/**
 * skyline-matrix.ts - Skyline (Profile) Matrix Storage
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A skyline or profile matrix stores a symmetric sparse matrix by rows, but
 * only from the leftmost nonzero of each row up to the diagonal. For row i the
 * stored columns are start[i]..i, packed contiguously. The envelope array
 * start and the prefix-summed offsets describe where every row begins, so an
 * element is addressed with one subtraction when it lies inside the profile
 * and is known to be zero otherwise.
 *
 * This is the classic storage for finite-element stiffness matrices, whose
 * nonzeros cluster near the diagonal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Element access:  O(1)
 *   Insert:          O(1)
 *   Space:           O(n + stored entries), at most n(n+1)/2
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The full symmetric matrix is a grid; stored cells are GREEN (sorted).
 *   - The diagonal is BLUE (active).
 *   - The entry being written or queried is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only the lower triangle is stored; the upper triangle is a mirror.
 *   - A row's profile can only grow leftward, never shrink.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Entry = [number, number, number];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { size?: number; entries?: Entry[] } | null) ?? {};
    const size = Math.max(1, Math.min(6, Math.round(task.size ?? 5)));
    const rawEntries: Entry[] = Array.isArray(task.entries)
        ? task.entries.filter((e) => Array.isArray(e) && e.length === 3)
        : [
              [3, 1, 7],
              [3, 3, 9],
              [4, 2, 5],
              [4, 0, 2],
              [2, 2, 4],
              [1, 0, 6],
          ];
    const entries: Entry[] = rawEntries.slice(0, 8).map(([i, j, v]) => [
        Math.max(0, Math.min(size - 1, Math.trunc(i))),
        Math.max(0, Math.min(size - 1, Math.trunc(j))),
        v,
    ]);

    const start = Array.from({ length: size }, (_, i) => i);
    const offset = Array.from({ length: size }, () => 0);
    let values: number[] = [];
    const mirror = new Map<string, number>();
    const key = (i: number, j: number): string => `${i},${j}`;
    let step = 0;

    const at = (i: number, j: number): number => {
        const r = Math.max(i, j);
        const c = Math.min(i, j);
        if (values.length > 0) {
            if (c < (start[r] ?? r)) return 0;
            return values[(offset[r] ?? 0) + (c - (start[r] ?? r))] ?? 0;
        }
        return mirror.get(key(i, j)) ?? mirror.get(key(j, i)) ?? 0;
    };

    const snapshot = (): number[][] =>
        Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => at(i, j)));

    const storageCount = (): number =>
        start.reduce((sum, s, i) => sum + (i - s + 1), 0);

    const cells = (active: [number, number] | null): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let i = 0; i < size; i += 1) {
            for (let j = 0; j < size; j += 1) {
                const represented = j <= i ? j >= (start[i] ?? i) : i >= (start[j] ?? j);
                const state: EntityState =
                    active && active[0] === i && active[1] === j
                        ? "comparing"
                        : i === j
                          ? "active"
                          : represented
                            ? "sorted"
                            : "unvisited";
                out.push({
                    id: `cell-${i}-${j}`,
                    type: "cell",
                    label: String(at(i, j)),
                    value: at(i, j),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: i, col: j, stored: represented },
                });
            }
        }
        return out;
    };

    const frame = (
        description: string,
        line: number,
        meta: VisualFrame["meta"],
        active: [number, number] | null = null,
    ): VisualFrame => ({
        stepNumber: step,
        entities: cells(active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const baseMeta = (): VisualFrame["meta"] => ({
        start: [...start],
        offset: [...offset],
        storage: values.length > 0 ? storageCount() : [...mirror.keys()].length,
        dense: (size * (size + 1)) / 2,
        matrix: snapshot(),
    });

    yield frame(
        `Initialize ${size} rows, each storing only its diagonal entry.`,
        0,
        baseMeta(),
    );
    step += 1;

    for (const [i, j, v] of entries) {
        const r = Math.max(i, j);
        const c = Math.min(i, j);
        mirror.set(key(r, c), v);
        mirror.set(key(c, r), v);
        yield frame(
            `Read entry (${r}, ${c}) = ${v}; it is mirrored at (${c}, ${r}).`,
            1,
            baseMeta(),
            [r, c],
        );
        step += 1;

        if (c < (start[r] ?? r)) start[r] = c;
        yield frame(
            `Extend the envelope of row ${r}: start[${r}] = ${start[r]}.`,
            2,
            baseMeta(),
            [r, c],
        );
        step += 1;
    }

    let total = 0;
    for (let i = 0; i < size; i += 1) {
        offset[i] = total;
        total += i - (start[i] ?? i) + 1;
    }
    yield frame(
        `Prefix-sum row lengths into offsets [${offset.join(", ")}] for ${total} stored slots.`,
        3,
        baseMeta(),
    );
    step += 1;

    values = new Array(total).fill(0);
    for (const [i, j, v] of entries) {
        const r = Math.max(i, j);
        const c = Math.min(i, j);
        const index = (offset[r] ?? 0) + (c - (start[r] ?? 0));
        values[index] = v;
        yield frame(
            `Write ${v} at slot ${index} for (${r}, ${c}); storage stays symmetric.`,
            4,
            baseMeta(),
            [r, c],
        );
        step += 1;
    }

    const queries: Array<[number, number]> = [
        [size - 1, size - 2],
        [size - 1, 0],
        [1, size - 1],
    ];
    for (const [qi, qj] of queries) {
        if (qi < 0 || qj < 0) continue;
        const value = at(qi, qj);
        yield frame(
            `Access (${qi}, ${qj}) = ${value}: inside the envelope uses one offset, outside is zero.`,
            5,
            { ...baseMeta(), queryRow: qi, queryCol: qj, queryValue: value },
            [qi, qj],
        );
        step += 1;
    }

    yield frame(
        `Done: ${storageCount()} stored values versus ${(size * (size + 1)) / 2} in a dense lower triangle.`,
        6,
        baseMeta(),
    );
}

/** The skyline matrix module, registered with the engine. */
const module: AlgorithmModule = {
    id: "skyline-matrix",
    name: "Skyline (Profile) Matrix",
    category: "data-structures",
    complexity: { time: "O(1) access", space: "O(n + nnz)" },
    defaultInput: {
        size: 5,
        entries: [
            [3, 1, 7],
            [3, 3, 9],
            [4, 2, 5],
            [4, 0, 2],
            [2, 2, 4],
            [1, 0, 6],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize n rows, each storing only its diagonal",
        "for each entry (i, j, v): let r = max(i, j) and c = min(i, j)",
        "extend the envelope: start[r] = min(start[r], c)",
        "prefix-sum each row length into offsets",
        "write v at offset[r] + (c - start[r]) and mirror it to (c, r)",
        "access (i, j) only when start[max] <= min <= max, else it is zero",
        "done: report stored count versus n(n+1)/2 dense lower triangle",
    ],
    education: {
        intuition:
            "Symmetric sparse matrices from meshes have nonzeros hugging the diagonal. Skyline storage keeps, for each row, only the slice from the leftmost nonzero to the diagonal, back to back in one array. Two small integer arrays, the row starts and their prefix offsets, turn any stored coordinate into an array index with a subtraction.",
        invariants: [
            "Row i stores exactly columns start[i] through i.",
            "The offsets are the prefix sums of the row lengths.",
            "A cell outside the envelope is exactly zero and is never stored.",
        ],
        correctness:
            "Because the matrix is symmetric, storing the lower triangle loses nothing: entry (i, j) with i > j is recovered from (j, i) by swapping. Within a row the profile begins at the leftmost nonzero, so every nonzero of that row has a slot, and the offset arithmetic maps (row, column) bijectively onto positions in the packed array. Cells outside the profile are zero by construction.",
        complexityRationale:
            "Each insertion updates one start entry and one packed slot, both constant time. Access checks the profile bound and computes one index, also constant time. Space is n integers for starts plus one value per stored cell, which never exceeds the n(n+1)/2 lower triangle.",
        uses: [
            "Finite-element stiffness matrices",
            "Sparse symmetric solvers such as Cholesky on profile matrices",
            "Circuit and structural analysis with naturally ordered unknowns",
        ],
        references: [
            "Golub and Van Loan, Matrix Computations, Section 4.3",
            "Duff, Erisman, and Reid, Direct Methods for Sparse Matrices",
        ],
        workedExample:
            "With size 5 and entries (3,1), (3,3), (4,2), (4,0), (2,2), (1,0), the envelope starts become [0, 0, 2, 1, 0]. Row 4 stores columns 0..4, five slots, while row 2 stores only columns 2..2, one slot. The total is 12 values instead of the 15 of a dense lower triangle, and querying (4, 2) returns 5 while (2, 0) returns 0 because it lies outside row 2's envelope.",
    },
};

export default module;
