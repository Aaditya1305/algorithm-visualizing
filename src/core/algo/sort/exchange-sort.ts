/**
 * exchange-sort.ts – Exchange Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Exchange sort fixes one output position at a time. For position i it compares
 * A[i] against every later element A[j] and swaps immediately whenever A[j] is
 * smaller, so the smallest remaining value migrates left one exchange at a
 * time. Unlike bubble sort the compared pair is not adjacent, and unlike
 * selection sort the swap happens on every improvement instead of once per
 * pass. After the inner loop, A[i] is the i-th smallest value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) comparisons in every case
 *   Space: O(1) auxiliary – in place, not stable
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars represent the array values.
 *   - The outer position i is YELLOW (comparing).
 *   - The inner position j is PINK (highlight).
 *   - A pair that just exchanged flashes RED (swapped).
 *   - The fixed prefix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable: a swap can jump an equal value over its twin.
 *   - In place: only the input array and a few counters.
 *   - Simple to prove correct and a useful contrast to selection sort.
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
 * The Exchange Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [5, 2, 4, 1, 3];
    const n = arr.length;
    let step = 0;
    let comparisons = 0;
    let swaps = 0;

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
        meta: { comparisons, swaps, sorted: [...arr], ...extra },
    });

    // Line 0: the untouched input.
    yield frame(0, "Initial array – no position is fixed yet.");
    step += 1;

    for (let i = 0; i < n - 1; i += 1) {
        // Line 1: start of the pass that fixes position i.
        yield frame(
            1,
            `Pass ${i + 1}: find the ${i + 1}-th smallest value for position ${i}.`,
            new Map<number, EntityState>([[i, "comparing"]]),
            { i },
        );
        step += 1;

        for (let j = i + 1; j < n; j += 1) {
            const left = arr[i] as number;
            const right = arr[j] as number;
            comparisons += 1;

            // Line 2: compare the candidate with the next element.
            yield frame(
                2,
                `Compare A[${i}]=${left} with A[${j}]=${right}.`,
                new Map<number, EntityState>([
                    [i, "comparing"],
                    [j, "highlight"],
                ]),
                { i, j },
            );
            step += 1;

            if (right < left) {
                arr[i] = right;
                arr[j] = left;
                swaps += 1;

                // Line 3: the smaller value jumped to the front.
                yield frame(
                    3,
                    `${right} < ${left} – exchange positions ${i} and ${j}.`,
                    new Map<number, EntityState>([
                        [i, "swapped"],
                        [j, "swapped"],
                    ]),
                    { i, j },
                );
                step += 1;
            }
        }

        // Line 4: position i is final.
        yield frame(
            4,
            `Position ${i} holds ${arr[i]} and is final.`,
            new Map<number, EntityState>([[i, "sorted"]]),
            { i },
        );
        step += 1;
    }

    // Line 5: everything is ordered.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(
        5,
        `Done: ${arr.join(", ")} is sorted after ${comparisons} comparisons and ${swaps} exchanges.`,
        sortedStates,
    );
}

/** The Exchange Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Lock the first position and compare it with everything to its right. Every time a smaller value appears, swap it into the locked position. By the end of the scan that position holds the smallest remaining value, so move the lock one step right and repeat.",
        invariants: [
            "Before pass i, positions 0 through i-1 hold the i smallest values in sorted order.",
            "During pass i, A[i] is the smallest value seen so far in positions i through j.",
        ],
        correctness:
            "The inner loop keeps A[i] equal to the minimum of A[i..n-1]: it only replaces A[i] when a strictly smaller value is found. Once the scan ends, A[i] is that minimum, so the prefix through i is sorted. Inducting over i fixes every position.",
        complexityRationale:
            "Pass i performs n-1-i comparisons, and the total (n-1) + (n-2) + ... + 1 is n(n-1)/2 = O(n²). Each exchange is constant work and no auxiliary array is used, so space is O(1).",
        uses: [
            "Teaching loop invariants on a simple quadratic sort",
            "Contrasting immediate swaps with selection sort's single swap",
            "Small arrays where simplicity beats asymptotics",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.2",
            "Sedgewick and Wayne, Algorithms, Section 2.1",
        ],
        workedExample:
            "Start [3, 1, 2]. Pass 0: compare 3 and 1, swap → [1, 3, 2]; compare 1 and 2, keep → [1, 3, 2]. Pass 1: compare 3 and 2, swap → [1, 2, 3]. The array is sorted.",
    },
    id: "exchange-sort",
    name: "Exchange Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(1)" },
    defaultInput: [5, 2, 4, 1, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: A ← input array of n values",
        "for i ← 0 to n-2:",
        "  for j ← i+1 to n-1: compare A[i] with A[j]",
        "  if A[j] < A[i]: exchange A[i] and A[j]",
        "  position i now holds the i-th smallest value",
        "done: A is sorted",
    ],
};

export default module;
