/**
 * pratt-shell-sort.ts – Shell Sort with Pratt's Gap Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shell sort is insertion sort applied to interleaved subsequences. The gap
 * sequence decides how those subsequences are spaced, and most sequences have
 * only empirical bounds. Pratt's sequence uses every number of the form
 * 2^p · 3^q, which gives a provable O(n log² n) worst case: after processing a
 * gap g, every element is within g positions of its final place in the sorted
 * order of its residue class, and the 3-smooth gaps shrink geometrically.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log² n) worst case
 *   Space: O(1) auxiliary – in place, not stable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the array values.
 *   - Elements of the current gap class are YELLOW (comparing).
 *   - The key being inserted is PINK (highlight).
 *   - Shifted elements flash RED (swapped).
 *   - The final ordered array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable: gapped moves can reorder equal values.
 *   - In place: the gapped insertion uses one temporary key.
 *   - The only classic Shell gap sequence with a proven subquadratic bound.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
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
 * All 3-smooth numbers below n, in descending order.
 *
 * @param n The array length.
 * @returns Pratt's gap sequence, largest first, always ending at 1 when n > 1.
 */
function prattGaps(n: number): number[] {
    const gaps: number[] = [];
    for (let power2 = 1; power2 < n; power2 *= 2) {
        for (let gap = power2; gap < n; gap *= 3) {
            gaps.push(gap);
        }
    }
    return [...new Set(gaps)].sort((a, b) => b - a);
}

/**
 * The Pratt Shell Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3];
    const n = arr.length;
    const gaps = prattGaps(n);
    let step = 0;
    let comparisons = 0;
    let moves = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, moves, sorted: [...arr], ...extra },
    });

    // Line 0: the untouched input.
    yield frame(0, `Initial array – Pratt gaps below ${n}: ${gaps.join(", ") || "none"}.`);
    step += 1;

    for (const gap of gaps) {
        // Line 1: a new gap class.
        yield frame(1, `Gap ${gap}: sort each interleaved subsequence.`, new Map(), { gap });
        step += 1;

        for (let i = gap; i < n; i += 1) {
            const key = arr[i] as number;
            let j = i;

            // Line 2: the next element of this residue class.
            yield frame(
                2,
                `i=${i}: take A[${i}]=${key} from residue class ${i % gap}.`,
                new Map<number, EntityState>([[i, "comparing"]]),
                { gap, i },
            );
            step += 1;

            // Line 3: remember the key and start walking left.
            yield frame(
                3,
                `key=${key}, j=${j}: compare with the previous element in the class.`,
                new Map<number, EntityState>([[i, "highlight"]]),
                { gap, i, j },
            );
            step += 1;

            while (j >= gap) {
                const previous = arr[j - gap] as number;
                comparisons += 1;
                const shift = previous > key;

                // Line 4: one comparison of the while loop.
                yield frame(
                    4,
                    shift
                        ? `A[${j - gap}]=${previous} > ${key} – shift it right by ${gap}.`
                        : `A[${j - gap}]=${previous} ≤ ${key} – stop shifting.`,
                    new Map<number, EntityState>([
                        [j - gap, "comparing"],
                        [j, "highlight"],
                    ]),
                    { gap, i, j, shifted: shift },
                );
                step += 1;

                if (!shift) break;
                arr[j] = previous;
                j -= gap;
                moves += 1;
            }

            arr[j] = key;

            // Line 5: drop the key into its slot.
            yield frame(
                5,
                `Place ${key} at index ${j}.`,
                new Map<number, EntityState>([[j, "swapped"]]),
                { gap, i, j },
            );
            step += 1;
        }
    }

    // Line 6: everything is ordered.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(
        6,
        `Done: ${arr.join(", ")} is sorted after ${comparisons} comparisons and ${moves} moves.`,
        sortedStates,
    );
}

/** The Pratt Shell Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Insertion sort is fast when elements are already close to their final place. Shell sort first sorts widely spaced subsequences so that every value travels a long way cheaply, then shrinks the gap. Pratt's gaps, the 3-smooth numbers, make the gaps shrink by factors of 2 or 3, which is what turns the intuition into a proof.",
        invariants: [
            "After finishing gap g, each residue class modulo g is sorted.",
            "The multiset of values never changes; only their positions do.",
        ],
        correctness:
            "Each gap pass is gapped insertion sort, so it leaves every subsequence i, i+g, i+2g, ... sorted. The final gap is 1, which is ordinary insertion sort over the whole array, so the array is sorted when the pass ends.",
        complexityRationale:
            "Pratt's analysis charges each comparison to a pair of gaps that shrink by 2 or 3. A 3-smooth gap sequence has O(log n) distinct gaps, and each pass costs O(n log n), giving O(n log² n) worst-case time. Only one key and a few indices are stored, so space is O(1).",
        uses: [
            "Teaching how gap sequences affect Shell sort",
            "A comparison sort with a proven subquadratic bound and no recursion",
            "Small or medium arrays where cache-friendly moves matter",
        ],
        references: [
            "Pratt, Shellsort and Sorting Networks, Ph.D. thesis, Stanford, 1972",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.1",
        ],
        workedExample:
            "For [5, 2, 4, 1, 3] the Pratt gaps below 5 are 4, 3, 2, 1. Gap 4 sorts [5] against [3] → [3, 2, 4, 1, 5]. Gap 3 sorts [2] against [5] → unchanged. Gap 2 sorts the odd and even classes separately. Gap 1 finishes with ordinary insertion sort.",
    },
    id: "pratt-shell-sort",
    name: "Pratt Shell Sort",
    category: "sorting",
    complexity: { time: "O(n log² n)", space: "O(1)" },
    defaultInput: [5, 2, 4, 1, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: A ← input of n values",
        "for each 3-smooth gap g below n, largest first:",
        "  for i ← g to n-1:",
        "    key ← A[i]; j ← i",
        "    while j ≥ g and A[j-g] > key: A[j] ← A[j-g]; j ← j-g",
        "    A[j] ← key",
        "done: A is sorted",
    ],
};

export default module;
