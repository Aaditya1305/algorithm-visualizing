/**
 * x-plus-y-sort.ts – X + Y Sorting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * X + Y sorting takes two collections of numbers and orders every pairwise
 * sum. Sorting the two inputs first turns the sums into a matrix whose rows
 * and columns are both ascending. A min-heap then holds one candidate per row:
 * the first not-yet-emitted sum of that row. Extracting the heap minimum emits
 * the next smallest sum overall, and that row advances by one column. This is
 * the classical O(mn log m) algorithm and a clean example of merging many
 * sorted sequences without materializing the whole matrix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(mn log m) after O(m log m + n log n) for the two input sorts
 *   Space: O(mn) for the output, O(m) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sum just extracted from the heap is PINK (highlight) in the caption.
 *   - The sum just appended to the output flashes RED (swapped).
 *   - All earlier output sums are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable in the output values: ties are broken by row, then column.
 *   - Works with negative numbers and duplicates.
 *   - Produces exactly |X| · |Y| bars, one per pair.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_X = [4, 1, 3];
const DEFAULT_Y = [2, 0, 5];

/**
 * Build the array of bar entities for a frame: the sorted output first, then
 * the pending heap candidates, one per row.
 *
 * @param values The sums emitted so far, in sorted order.
 * @param states Optional index → state overrides for the output bars.
 * @param pending The heap entries not yet emitted.
 * @returns An array of bars with unset positions for the layout engine.
 */
function makeBars(
    values: number[],
    states: Map<number, EntityState> = new Map(),
    pending: HeapEntry[] = [],
): VisualEntity[] {
    const bars: VisualEntity[] = values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    for (const entry of [...pending].sort((a, b) => a.row - b.row)) {
        bars.push({
            id: `pending-${entry.row}`,
            type: "bar",
            label: String(entry.sum),
            value: entry.sum,
            state: "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { pending: true, row: entry.row, column: entry.column },
        });
    }
    return bars;
}

interface HeapEntry {
    sum: number;
    row: number;
    column: number;
}

/**
 * The X + Y Sort generator.
 *
 * @param input An object `{ x, y }` holding the two collections, or the default.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = input as { x?: unknown; y?: unknown } | null;
    const x = raw && Array.isArray(raw.x) ? [...(raw.x as number[])] : [...DEFAULT_X];
    const y = raw && Array.isArray(raw.y) ? [...(raw.y as number[])] : [...DEFAULT_Y];
    x.sort((a, b) => a - b);
    y.sort((a, b) => a - b);

    const rows = x.length;
    const columns = y.length;
    const output: number[] = [];
    const heap: HeapEntry[] = [];

    let step = 0;
    let comparisons = 0;
    let extracted = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(output, states, heap),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, heapSize: heap.length, extracted, ...extra },
    });

    /** Heap order: sum, then row, then column, so ties are deterministic. */
    const before = (a: HeapEntry, b: HeapEntry): boolean => {
        comparisons += 1;
        if (a.sum !== b.sum) {
            return a.sum < b.sum;
        }
        if (a.row !== b.row) {
            return a.row < b.row;
        }
        return a.column < b.column;
    };

    const push = (entry: HeapEntry): void => {
        heap.push(entry);
        let index = heap.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            if (!before(heap[index] as HeapEntry, heap[parent] as HeapEntry)) {
                break;
            }
            const swap = heap[parent] as HeapEntry;
            heap[parent] = heap[index] as HeapEntry;
            heap[index] = swap;
            index = parent;
        }
    };

    const pop = (): HeapEntry => {
        const top = heap[0] as HeapEntry;
        const last = heap.pop() as HeapEntry;
        if (heap.length > 0) {
            heap[0] = last;
            let index = 0;
            for (;;) {
                const left = 2 * index + 1;
                const right = left + 1;
                let best = index;
                if (
                    left < heap.length &&
                    before(heap[left] as HeapEntry, heap[best] as HeapEntry)
                ) {
                    best = left;
                }
                if (
                    right < heap.length &&
                    before(heap[right] as HeapEntry, heap[best] as HeapEntry)
                ) {
                    best = right;
                }
                if (best === index) {
                    break;
                }
                const swap = heap[index] as HeapEntry;
                heap[index] = heap[best] as HeapEntry;
                heap[best] = swap;
                index = best;
            }
        }
        return top;
    };

    yield frame(
        `Initial: sort X = [${x.join(", ")}] and Y = [${y.join(", ")}] so every row is ascending.`,
        0,
    );

    for (let row = 0; row < rows && columns > 0; row += 1) {
        const sum = (x[row] as number) + (y[0] as number);
        push({ sum, row, column: 0 });
        yield frame(`Seed row ${row}: ${x[row]} + ${y[0]} = ${sum}.`, 1, new Map(), { row, sum });
    }

    while (heap.length > 0) {
        const next = heap[0] as HeapEntry;
        yield frame(
            `Extract the smallest sum ${next.sum} from row ${next.row}, column ${next.column}.`,
            2,
            new Map(),
            { row: next.row, column: next.column, sum: next.sum },
        );
        const min = pop();

        output.push(min.sum);
        extracted += 1;

        const written = new Map<number, EntityState>();
        for (let i = 0; i < output.length - 1; i += 1) {
            written.set(i, "sorted");
        }
        written.set(output.length - 1, "swapped");
        yield frame(
            `Append ${min.sum} to the output; ${output.length} of ${rows * columns} sums are placed.`,
            3,
            written,
            {
                sum: min.sum,
            },
        );

        if (min.column + 1 < columns) {
            const nextSum = (x[min.row] as number) + (y[min.column + 1] as number);
            push({ sum: nextSum, row: min.row, column: min.column + 1 });
            yield frame(`Advance row ${min.row} and push the next sum ${nextSum}.`, 4, written, {
                row: min.row,
                sum: nextSum,
            });
        } else {
            yield frame(`Row ${min.row} is exhausted; no further sum to push.`, 4, written, {
                row: min.row,
            });
        }

        yield frame(
            `The heap still holds ${heap.length} row candidates; continue until all rows are exhausted.`,
            5,
            written,
            {
                heapSize: heap.length,
            },
        );
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < output.length; i += 1) {
        done.set(i, "sorted");
    }
    yield frame(`Done: all ${output.length} pairwise sums are sorted.`, 6, done);
}

/** The X + Y Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "x-plus-y-sort",
    name: "X + Y Sorting",
    category: "sorting",
    complexity: { time: "O(mn log m)", space: "O(mn)" },
    defaultInput: { x: DEFAULT_X, y: DEFAULT_Y },
    visualType: "array",
    run,
    pseudocode: [
        "start: sort X and Y ascending",
        "seed a min-heap with x[i] + y[0] for every row i",
        "extract the smallest sum from the heap",
        "append it to the output",
        "advance that row to its next column and push the new sum",
        "repeat until every row is exhausted",
        "done: all pairwise sums are sorted",
    ],
    education: {
        intuition:
            "After sorting both inputs, the sum matrix has ascending rows and ascending columns. The smallest remaining sum must be the head of some row, so keeping one head per row in a min-heap lets us pull sums out in order without ever building the matrix.",
        invariants: [
            "The output prefix is sorted and contains the smallest sums emitted so far.",
            "Each non-exhausted row contributes exactly one entry to the heap: its smallest unemitted sum.",
            "Every pair (i, j) belongs to exactly one row i and is emitted when that row reaches column j.",
        ],
        correctness:
            "Row i is ascending because Y is sorted, so its unemitted sums start at its heap candidate. The heap minimum is therefore the smallest unemitted sum across all rows, which is the smallest unemitted pairwise sum overall. Emitting it and advancing that row preserves the invariant. After all m·n pairs are emitted the output is the sorted multiset of sums.",
        complexityRationale:
            "There are m·n extractions and at most m·n pushes, each touching a heap of height O(log m), so the heap work is O(mn log m). Sorting the inputs adds O(m log m + n log n). The output stores m·n sums; the heap and row pointers need only O(m) extra space.",
        uses: [
            "Computational geometry, such as sorting pairwise coordinate sums",
            "Combining two ranked lists into all-pairs scores",
            "Teaching multiway merging and heap frontiers",
        ],
        references: [
            "Harper, L. H., Payne, T. H., Savage, J. E., and Straus, E., Sorting X + Y, Communications of the ACM, 1975",
            "Fredman, M. L., Two applications of a probabilistic search technique, 1976",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4 (multiway merging)",
        ],
        workedExample:
            "For X = [4, 1, 3] and Y = [2, 0, 5] the sorted inputs are X = [1, 3, 4] and Y = [0, 2, 5]. Rows are [1,3,6], [3,5,8], and [4,6,9]. Seeding with 1, 3, 4 and repeatedly taking the heap minimum emits 1, 3, 3, 4, 5, 6, 6, 8, 9.",
    },
};

export default module;
