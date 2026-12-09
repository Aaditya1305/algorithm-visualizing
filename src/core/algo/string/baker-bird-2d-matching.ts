/**
 * baker-bird-2d-matching.ts – Baker-Bird two-dimensional pattern matching
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds every occurrence of a rectangular pattern inside a rectangular text.
 * Instead of comparing the whole block at every position, it first runs an
 * Aho-Corasick automaton over the pattern rows: scanning a text row tells,
 * for each column, which pattern row ends there. Then it runs a KMP pass down
 * each column over those row indices. A column that sees the rows 0, 1, ...,
 * p-1 in order marks a complete occurrence of the pattern.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * m + p * w) for an n x m text and a p x w pattern
 *   Space: O(n * m) for the recorded row matches
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pattern cells sit in the first rows of the grid.
 *   - A row match is YELLOW (comparing).
 *   - The column under inspection is PINK (highlight).
 *   - A completed occurrence is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AcNode {
    next: Map<string, number>;
    fail: number;
    out: number[];
}

/**
 * Build one grid cell.
 *
 * @param row Grid row.
 * @param col Grid column.
 * @param label Character shown in the cell.
 * @param state Visual state.
 * @returns A cell entity.
 */
function C(row: number, col: number, label: string, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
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

/**
 * The Baker-Bird generator.
 *
 * @param input `{ text, pattern }` where both are arrays of equal-length rows.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string[]; pattern?: string[] } | null) ?? {};
    const text = task.text ?? ["xxabx", "xxcax", "abcaa", "caxxx"];
    const pattern = task.pattern ?? ["ab", "ca"];

    const rows = text.length;
    const cols = rows > 0 ? text[0]?.length ?? 0 : 0;
    const pRows = pattern.length;
    const pCols = pRows > 0 ? pattern[0]?.length ?? 0 : 0;

    let step = 0;
    const occurrences: Array<[number, number]> = [];

    const key = (row: number, col: number): string => `${row}-${col}`;

    const build = (states: Map<string, EntityState>): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < pRows; row += 1) {
            for (let col = 0; col < pCols; col += 1) {
                entities.push(C(row, col, pattern[row]?.[col] ?? " ", states.get(key(row, col)) ?? "idle"));
            }
        }
        for (let row = 0; row < rows; row += 1) {
            const line = text[row] ?? "";
            for (let col = 0; col < line.length; col += 1) {
                const gridRow = pRows + 1 + row;
                entities.push(C(gridRow, col, line[col] ?? " ", states.get(key(gridRow, col)) ?? "idle"));
            }
        }
        return entities;
    };

    const frame = (
        line: number,
        description: string,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean | number[] | number[][]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: build(states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, `Pattern ${pRows}x${pCols} over text ${rows}x${cols}; build the row automaton.`, new Map(), {
        rows,
        cols,
        pRows,
        pCols,
        occurrences: [],
    });
    step += 1;

    if (pRows === 0 || pCols === 0 || rows === 0 || cols === 0 || rows < pRows || cols < pCols) {
        yield frame(4, "The pattern does not fit inside the text.", new Map(), {
            rows,
            cols,
            pRows,
            pCols,
            occurrences: [],
        });
        return;
    }

    const nodes: AcNode[] = [{ next: new Map(), fail: 0, out: [] }];

    for (let row = 0; row < pRows; row += 1) {
        let state = 0;
        for (const ch of pattern[row] ?? "") {
            let nxt = nodes[state]?.next.get(ch);
            if (nxt === undefined) {
                nxt = nodes.length;
                nodes.push({ next: new Map(), fail: 0, out: [] });
                nodes[state]?.next.set(ch, nxt);
            }
            state = nxt;
        }
        nodes[state]?.out.push(row);
    }

    const queue: number[] = [];
    for (const child of nodes[0]?.next.values() ?? []) {
        nodes[child]!.fail = 0;
        queue.push(child);
    }
    while (queue.length > 0) {
        const state = queue.shift() as number;
        for (const [ch, child] of nodes[state]?.next ?? []) {
            let fail = nodes[state]?.fail ?? 0;
            while (fail !== 0 && !nodes[fail]?.next.has(ch)) {
                fail = nodes[fail]?.fail ?? 0;
            }
            const candidate = nodes[fail]?.next.get(ch);
            nodes[child]!.fail = candidate !== undefined && candidate !== child ? candidate : 0;
            for (const out of nodes[nodes[child]!.fail]?.out ?? []) {
                nodes[child]!.out.push(out);
            }
            queue.push(child);
        }
    }

    const rowMatch: number[][][] = [];
    for (let row = 0; row < rows; row += 1) {
        const line = text[row] ?? "";
        let state = 0;
        const values: number[][] = [];
        const states = new Map<string, EntityState>();
        for (let col = 0; col < line.length; col += 1) {
            const ch = line[col] as string;
            while (state !== 0 && !nodes[state]?.next.has(ch)) {
                state = nodes[state]?.fail ?? 0;
            }
            state = nodes[state]?.next.get(ch) ?? 0;
            const outs = [...new Set(nodes[state]?.out ?? [])].sort((a, b) => a - b);
            values.push(outs);
            if (outs.length > 0) {
                states.set(key(pRows + 1 + row, col), "comparing");
                for (const matched of outs) {
                    for (let k = col - pCols + 1; k <= col; k += 1) {
                        if (k >= 0) states.set(key(pRows + row - matched, k), "highlight");
                    }
                }
            }
        }
        rowMatch.push(values);
        yield frame(
            1,
            `Scan text row ${row}: ${values.reduce((sum, list) => sum + list.length, 0)} pattern-row match(es).`,
            states,
            { row, rowMatch: values, occurrences: occurrences.map((pair) => [...pair]) },
        );
        step += 1;
    }

    for (let col = 0; col < cols; col += 1) {
        const states = new Map<string, EntityState>();
        for (let row = 0; row < rows; row += 1) {
            states.set(key(pRows + 1 + row, col), "highlight");
        }

        let progress = new Set<number>([0]);
        for (let row = 0; row < rows; row += 1) {
            const mask = new Set(rowMatch[row]?.[col] ?? []);
            const nextProgress = new Set<number>();
            if (mask.has(0)) nextProgress.add(1);
            for (const matched of progress) {
                if (mask.has(matched)) nextProgress.add(matched + 1);
            }
            progress = nextProgress;

            if (progress.has(pRows)) {
                progress.delete(pRows);
                const top = row - pRows + 1;
                const left = col - pCols + 1;
                if (top >= 0 && left >= 0) {
                    occurrences.push([top, left]);
                    const done = new Map(states);
                    for (let r = top; r <= row; r += 1) {
                        for (let c = left; c <= col; c += 1) {
                            done.set(key(pRows + 1 + r, c), "sorted");
                        }
                    }
                    yield frame(3, `Rows 0..${pRows - 1} matched down column ${col}; occurrence at (${top}, ${left}).`, done, {
                        col,
                        top,
                        left,
                        occurrences: occurrences.map((pair) => [...pair]),
                    });
                    step += 1;
                }
            }
        }

        yield frame(2, `Column ${col} finished; KMP progress reset for the next column.`, states, {
            col,
            occurrences: occurrences.map((pair) => [...pair]),
        });
        step += 1;
    }

    occurrences.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const finalStates = new Map<string, EntityState>();
    for (const [top, left] of occurrences) {
        for (let row = top; row < top + pRows; row += 1) {
            for (let col = left; col < left + pCols; col += 1) {
                finalStates.set(key(pRows + 1 + row, col), "sorted");
            }
        }
    }

    yield frame(
        4,
        occurrences.length === 0
            ? "No occurrence of the pattern was found."
            : `Found ${occurrences.length} occurrence(s): ${occurrences.map((pair) => `(${pair[0]}, ${pair[1]})`).join(", ")}.`,
        finalStates,
        { occurrences: occurrences.map((pair) => [...pair]) },
    );
}

/** The Baker-Bird module, registered with the engine. */
const module: AlgorithmModule = {
    id: "baker-bird-2d-matching",
    name: "Baker-Bird 2D Matching",
    category: "string",
    complexity: { time: "O(n*m + p*w)", space: "O(n*m)" },
    defaultInput: {
        text: ["xxabx", "xxcax", "abcaa", "caxxx"],
        pattern: ["ab", "ca"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the Aho-Corasick automaton for the pattern rows",
        "scan each text row and record which pattern row ends at each column",
        "run KMP down each column over the recorded row indices",
        "a full vertical run of rows marks a pattern occurrence",
        "done: highlight every occurrence",
    ],
    education: {
        intuition:
            "Match the pattern one dimension at a time. A row automaton reduces each text row to a sequence of row labels, and a column scan then looks for the labels 0, 1, ..., p-1 in order.",
        invariants: [
            "rowMatch[i][j] is the pattern row ending at text cell (i, j), or -1 when none ends there.",
            "progress counts how many consecutive pattern rows have matched down the current column ending at the current text row.",
            "Every recorded occurrence has its full p x w block equal to the pattern.",
        ],
        correctness:
            "The Aho-Corasick automaton reports every pattern row that is a suffix of the text prefix scanned so far, so rowMatch is exact. Since all pattern rows have equal length, at most one row can end at a cell. The column pass is KMP on the strictly increasing pattern 0..p-1, which has no non-empty border, so its simple reset rule is exact. A run of p rows at column j ending at row i therefore means each pattern row matched at the same columns, which is precisely a pattern occurrence with top-left (i-p+1, j-w+1).",
        complexityRationale:
            "Building the automaton costs O(p*w). Each text character is scanned once, and each column pass is O(n), giving O(n*m) after the O(p*w) setup. Storing rowMatch takes O(n*m) space.",
        uses: [
            "Finding a shape in an image or bitmap",
            "Locating a submatrix in a matrix of symbols",
            "Two-dimensional text search in scanned documents",
        ],
        references: [
            "Baker, A Technique for Extending Fast String Matching to Two Dimensions, 1978",
            "Bird, Two Dimensional Pattern Matching, 1977",
            "Aho and Corasick, Efficient String Matching: An Aid to Bibliographic Search, 1975",
        ],
        workedExample:
            'With pattern ["ab", "ca"] and text ["xxabx", "xxcax", "abcaa", "caxxx"], the row automaton marks "ab" at row 0 column 3 and "ca" at row 1 column 3, so the column pass completes at (0, 2); the second occurrence is at (2, 0).',
    },
};

export default module;
