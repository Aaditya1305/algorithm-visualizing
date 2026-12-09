/**
 * rank-sort.ts – Rank Sort (Enumeration Sort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rank sort finds each element's final position directly. For every element it
 * counts how many elements are strictly smaller, breaking ties by original
 * index so equal values keep their order. That count is exactly the index the
 * element occupies in the sorted output, so a single placement pass finishes
 * the job. The price is an all-pairs comparison loop, which makes it quadratic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) comparisons in every case
 *   Space: O(n) – one rank per element plus the output array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the array currently being examined.
 *   - The outer element is YELLOW (comparing), the inner one PINK (highlight).
 *   - Placed output values turn GREEN (sorted) as the ranks fill in.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: the tie-break on original index preserves equal elements' order.
 *   - Not in place: it needs a separate output array.
 *   - Educational: it makes the meaning of a rank explicit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build the array of bar entities for a frame. */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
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
}

/**
 * The Rank Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3];
    const n = arr.length;
    const ranks: number[] = new Array<number>(n).fill(0);
    const output: number[] = new Array<number>(n).fill(0);
    let step = 0;
    let comparisons = 0;
    let placements = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        entities: VisualEntity[],
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            comparisons,
            placements,
            ranks: [...ranks],
            sorted: [...output],
            ...extra,
        },
    });

    // Line 0: the untouched input with every rank at zero.
    yield frame(0, `Initial array; every rank starts at 0.`, makeBars(arr));
    step += 1;

    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const a = arr[i] as number;
            const b = arr[j] as number;
            comparisons += 1;
            // Line 1 and line 2: compare the pair, incrementing the rank when
            // b precedes a in sorted order.
            const increment = b < a || (b === a && j < i);
            if (increment) {
                ranks[i] = (ranks[i] as number) + 1;
            }
            yield frame(
                increment ? 2 : 1,
                `Compare A[${i}]=${a} with A[${j}]=${b}: rank[${i}] ${increment ? `grows to ${ranks[i]}` : `stays ${ranks[i]}`}.`,
                makeBars(
                    arr,
                    new Map<number, EntityState>([
                        [i, "comparing"],
                        [j, "highlight"],
                    ]),
                ),
                { i, j, incremented: increment },
            );
            step += 1;
        }
    }

    for (let i = 0; i < n; i += 1) {
        const position = ranks[i] as number;
        output[position] = arr[i] as number;
        placements += 1;
        // Line 3: write the value at its rank.
        yield frame(
            3,
            `Place ${arr[i]} at output index ${position} (its rank).`,
            makeBars(output, new Map([[position, "sorted"]])),
            { source: i, position },
        );
        step += 1;
    }

    // Line 4: the output is fully ordered.
    yield frame(
        4,
        `Done: ${output.join(", ")} is sorted after ${comparisons} comparisons.`,
        makeBars(output, new Map(output.map((_, index) => [index, "sorted" as EntityState]))),
    );
}

/** The Rank Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If you know how many elements are smaller than a value, you know exactly where it belongs. Count that for every element, then drop each one into its slot.",
        invariants: [
            "After processing all pairs, rank[i] equals the number of elements that must precede A[i].",
            "The ranks are a permutation of 0 through n-1.",
        ],
        correctness:
            "For distinct values the count of smaller elements is precisely the index in sorted order. For ties, counting only the elements with a smaller index keeps equal values in their original order, so the placement is stable and the output is sorted.",
        complexityRationale:
            "The double loop performs n squared comparisons regardless of the input order, and each placement is constant work. One rank array and one output array of length n give O(n) space.",
        uses: [
            "Teaching the definition of an element's rank",
            "Building a permutation from pairwise comparisons",
            "Small inputs where clarity matters more than speed",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2",
            "Sedgewick and Wayne, Algorithms, Section 2.1",
        ],
        workedExample:
            "For [3, 1, 2]: the rank of 3 is 2, of 1 is 0, and of 2 is 1. Placing each value at its rank yields [1, 2, 3].",
    },
    id: "rank-sort",
    name: "Rank Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: [5, 2, 4, 1, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start with the input array and a rank of 0 for every position",
        "for each pair (i, j): compare A[i] with A[j]",
        "if A[j] < A[i], or they are equal and j < i: increment rank[i]",
        "place A[i] into the output at index rank[i]",
        "done: the output array is sorted",
    ],
};

export default module;
