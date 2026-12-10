/**
 * center-star-multiple-alignment.ts - Center-star multiple sequence alignment.
 *
 * Aligning many sequences at once is expensive, so the center-star heuristic
 * picks the sequence with the smallest total pairwise distance as a center and
 * aligns every other sequence to it. The pairwise alignments are then woven
 * into one column grid: a column exists for each center character plus one for
 * every insertion any sequence needs. The result is a 2-approximation of the
 * optimal sum-of-pairs alignment.
 *
 *   Time:  O(k² · L²) for k sequences of length L
 *   Space: O(k · L) for the column grid
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Alignment {
    /** Center sequence with gaps. */
    a: string;
    /** Other sequence with gaps. */
    b: string;
    /** Alignment distance (match 0, mismatch 1, gap 1). */
    score: number;
}

/** Global alignment by dynamic programming, preferring diagonal moves on ties. */
function align(a: string, b: string): Alignment {
    const n = a.length;
    const m = b.length;
    const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    for (let i = 0; i <= n; i += 1) (dp[i] as number[])[0] = i;
    for (let j = 0; j <= m; j += 1) (dp[0] as number[])[j] = j;
    for (let i = 1; i <= n; i += 1) {
        for (let j = 1; j <= m; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            (dp[i] as number[])[j] = Math.min(
                ((dp[i - 1] as number[])[j] ?? 0) + 1,
                ((dp[i] as number[])[j - 1] ?? 0) + 1,
                ((dp[i - 1] as number[])[j - 1] ?? 0) + cost,
            );
        }
    }
    let i = n;
    let j = m;
    const aRev: string[] = [];
    const bRev: string[] = [];
    while (i > 0 || j > 0) {
        const cost = i > 0 && j > 0 && a[i - 1] === b[j - 1] ? 0 : 1;
        if (i > 0 && j > 0 && (dp[i] as number[])[j] === ((dp[i - 1] as number[])[j - 1] ?? 0) + cost) {
            aRev.push(a[i - 1] ?? "");
            bRev.push(b[j - 1] ?? "");
            i -= 1;
            j -= 1;
        } else if (i > 0 && (dp[i] as number[])[j] === ((dp[i - 1] as number[])[j] ?? 0) + 1) {
            aRev.push(a[i - 1] ?? "");
            bRev.push("-");
            i -= 1;
        } else {
            aRev.push("-");
            bRev.push(b[j - 1] ?? "");
            j -= 1;
        }
    }
    return { a: aRev.reverse().join(""), b: bRev.reverse().join(""), score: (dp[n] as number[])[m] ?? 0 };
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function grid(rows: string[], states: EntityState[] = []): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.split("").forEach((char, c) => entities.push(cell(r, c, char, states[r] ?? "idle")));
    });
    return entities;
}

/**
 * The center-star generator.
 *
 * @param input `{ sequences }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sequences?: string[] } | null) ?? {};
    const sequences = Array.isArray(task.sequences) && task.sequences.length >= 2
        ? task.sequences.map((sequence) => String(sequence))
        : ["GATTACA", "GATACA", "GACTACA"];
    const k = sequences.length;
    const distances: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));

    let step = 0;
    let displayRows: string[] = sequences.slice();
    let displayStates: EntityState[] = sequences.map(() => "idle");
    let pairwise: Alignment | null = null;
    let meta: VisualFrame["meta"] = {};

    const frame = (description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step,
        entities: grid(displayRows, displayStates),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            sequences: sequences.slice(),
            distances: distances.map((row) => row.slice()),
            ...meta,
        },
    });

    yield frame(`Align ${k} sequences: ${sequences.join(", ")}.`, 0);
    step += 1;

    for (let i = 0; i < k; i += 1) {
        for (let j = i + 1; j < k; j += 1) {
            const alignment = align(sequences[i] ?? "", sequences[j] ?? "");
            (distances[i] as number[])[j] = alignment.score;
            (distances[j] as number[])[i] = alignment.score;
            displayRows = [sequences[i] ?? "", sequences[j] ?? ""];
            displayStates = ["comparing", "comparing"];
            pairwise = alignment;
            meta = { pair: [i, j], distance: alignment.score, score: alignment.score };
            yield frame(
                `Distance between sequence ${i} and sequence ${j} is ${alignment.score}.`,
                1,
            );
            step += 1;
        }
    }

    const totals = distances.map((row) => row.reduce((sum, value) => sum + value, 0));
    let center = 0;
    for (let i = 1; i < k; i += 1) {
        if ((totals[i] ?? 0) < (totals[center] ?? 0)) center = i;
    }
    displayRows = sequences.slice();
    displayStates = sequences.map((_, index) => (index === center ? "sorted" : "idle"));
    meta = { center, centerSequence: sequences[center] ?? "", totals: totals.slice() };
    yield frame(`Choose sequence ${center} as the center with total distance ${totals[center]}.`, 2);
    step += 1;

    const centerLength = (sequences[center] ?? "").length;
    const columns: string[][] = (sequences[center] ?? "").split("").map((char) => [char]);
    const centerToColumn: number[] = Array.from({ length: centerLength }, (_, index) => index);
    const order: number[] = [center];
    const pairwiseBySequence = new Map<number, Alignment>();

    for (let s = 0; s < k; s += 1) {
        if (s === center) continue;
        const alignment = align(sequences[center] ?? "", sequences[s] ?? "");
        pairwiseBySequence.set(s, alignment);
        displayRows = [alignment.a, alignment.b];
        displayStates = ["sorted", "comparing"];
        pairwise = alignment;
        meta = { sequence: s, center, score: alignment.score };
        yield frame(`Align sequence ${s} to the center with distance ${alignment.score}.`, 3);
        step += 1;

        let position = 0;
        for (let index = 0; index < alignment.a.length; index += 1) {
            const centerChar = alignment.a[index] ?? "-";
            const otherChar = alignment.b[index] ?? "-";
            if (centerChar !== "-") {
                const column = centerToColumn[position] ?? 0;
                (columns[column] as string[]).push(otherChar);
                position += 1;
            } else {
                const insertAt = position < centerLength ? (centerToColumn[position] ?? columns.length) : columns.length;
                const newColumn = new Array<string>(order.length).fill("-");
                newColumn.push(otherChar);
                columns.splice(insertAt, 0, newColumn);
                for (let q = position; q < centerLength; q += 1) {
                    centerToColumn[q] = (centerToColumn[q] ?? 0) + 1;
                }
            }
        }
        for (const column of columns) {
            while (column.length < order.length + 1) column.push("-");
        }
        order.push(s);

        const rowCount = columns[0]?.length ?? 1;
        displayRows = Array.from({ length: rowCount }, (_, row) =>
            columns.map((column) => column[row] ?? "-").join(""),
        );
        displayStates = displayRows.map((_, row) => (row === 0 ? "sorted" : "highlight"));
        meta = { sequence: s, center, order: order.slice(), rows: displayRows.slice() };
        yield frame(`Merge sequence ${s} into ${columns.length} shared column(s).`, 4);
        step += 1;
    }

    displayStates = displayRows.map(() => "sorted");
    const finalRows = displayRows.slice();
    meta = {
        center,
        centerSequence: sequences[center] ?? "",
        order: order.slice(),
        rows: finalRows,
        pairwiseScore: pairwise?.score ?? 0,
        columnCount: columns.length,
    };
    yield frame(`Return the alignment with ${columns.length} columns.`, 5);
}

/** The center-star multiple alignment module, registered with the engine. */
const module: AlgorithmModule = {
    id: "center-star-multiple-alignment",
    name: "Center-Star Multiple Alignment",
    category: "string",
    complexity: { time: "O(k² · L²)", space: "O(k · L)" },
    defaultInput: { sequences: ["GATTACA", "GATACA", "GACTACA"] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the k sequences",
        "compute the pairwise alignment distance for every pair",
        "choose the center with the smallest total distance",
        "align every other sequence to the center",
        "merge the pairwise alignments into shared columns",
        "return the multiple alignment",
    ],
    education: {
        intuition:
            "One good sequence can anchor the whole alignment. If every sequence is aligned to a center that is close to all of them, the resulting columns stay consistent even though no two non-center sequences were aligned directly.",
        invariants: [
            "Removing gaps from any row recovers the original sequence.",
            "All rows have the same length.",
            "The center row never changes once chosen; each merge only inserts columns.",
        ],
        correctness:
            "Each pairwise alignment is an optimal global alignment of its two sequences. When it is woven into the grid, columns are inserted for center gaps and appended for center characters, so the projection onto the center and that sequence is unchanged. Every row therefore stays a gapped version of its sequence, and all rows share the column count.",
        complexityRationale:
            "There are O(k²) pairs, each aligned with an L by L dynamic-programming table. Merging inserts at most O(k · L) columns and each row holds one character per column, which is the linear space bound.",
        uses: [
            "Multiple protein or DNA sequence alignment",
            "Building a consensus from several noisy strings",
            "Teaching approximation ratios for NP-hard alignment problems",
        ],
        references: [
            "Gusfield, Efficient methods for multiple sequence alignment with guaranteed error bounds, 1993",
            "Setubal and Meidanis, Introduction to Computational Molecular Biology, alignment chapter",
        ],
        workedExample:
            'For "GATTACA", "GATACA", and "GACTACA" the pairwise distances pick the sequence closest to the other two as center; aligning the rest to it and merging the gaps yields a three-row block with equal row lengths.',
    },
};

export default module;
