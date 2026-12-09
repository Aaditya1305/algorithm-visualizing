/**
 * permutation-enumeration-sort.ts – Permutation Enumeration Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A deterministic brute-force sort. It walks every permutation of the input
 * using Heap's algorithm, checks each one for being nondecreasing, and stops at
 * the first sorted permutation. Unlike a random bogo sort it never repeats a
 * permutation and always terminates within n! checks. Heap's algorithm is
 * attractive here because it produces each permutation with a single swap.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n!) worst case, O(n) best case (already sorted)
 *   Space: O(n) for the counter array and the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two swapped bars flash RED (swapped).
 *   - A permutation under test is YELLOW (comparing).
 *   - The sorted permutation is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exhaustive: it inspects every permutation at most once.
 *   - Deterministic: the order of permutations depends only on the input.
 *   - Hopeless beyond tiny inputs, which is the point of the demonstration.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** True when the array is nondecreasing. */
function isSorted(arr: number[]): boolean {
    return arr.every((value, index) => index === 0 || (arr[index - 1] as number) <= value);
}

/**
 * The Permutation Enumeration Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [4, 2, 6, 1, 5, 3];
    const n = arr.length;

    let step = 0;
    let permutations = 1;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { permutations },
    });

    yield frame(new Map(), "Initial array – the first permutation to test.", 0);

    if (isSorted(arr)) {
        yield frame(
            new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
            "The input is already sorted.",
            2,
        );
        yield frame(
            new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
            `Done after ${permutations} permutation(s).`,
            4,
        );
        return;
    }

    // Heap's algorithm: c[i] counts how many swaps have been made at level i.
    const c = new Array<number>(n).fill(0);
    let i = 0;

    while (i < n) {
        const ci = c[i] ?? 0;

        if (ci < i) {
            const j = i % 2 === 0 ? 0 : ci;
            const a = arr[j] as number;
            const b = arr[i] as number;
            arr[j] = b;
            arr[i] = a;
            permutations += 1;

            yield frame(
                new Map<number, EntityState>([
                    [j, "swapped"],
                    [i, "swapped"],
                ]),
                `Generated permutation ${permutations}: swapped positions ${j} and ${i}.`,
                1,
            );

            if (isSorted(arr)) {
                yield frame(
                    new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
                    "This permutation is nondecreasing – stop.",
                    2,
                );
                yield frame(
                    new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
                    `Done after ${permutations} permutation(s).`,
                    4,
                );
                return;
            }

            yield frame(
                new Map<number, EntityState>([[i, "comparing"]]),
                "Not sorted – advance the counters and generate the next permutation.",
                3,
            );

            c[i] = ci + 1;
            i = 0;
        } else {
            c[i] = 0;
            i += 1;
        }
    }

    // All permutations were exhausted; this is unreachable for a finite input
    // because the sorted permutation is among them.
    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
        `Done after ${permutations} permutation(s).`,
        4,
    );
}

/** The Permutation Enumeration Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "List every possible ordering of the input and stop at the first one that is sorted. Heap's algorithm lists them cheaply, changing only one adjacent pair at a time, so each candidate is one swap away from the previous one.",
        invariants: [
            "Every generated arrangement is a permutation of the original multiset.",
            "Heap's algorithm generates each permutation exactly once.",
            "No permutation is tested twice.",
        ],
        correctness:
            "The sorted arrangement is itself a permutation of the input, so an exhaustive enumeration must reach it. The first nondecreasing permutation encountered is therefore a sorted version of the input. Since the enumeration is finite, the loop terminates.",
        complexityRationale:
            "There are n! permutations and each is checked in O(n), so the worst case is O(n! · n). The best case is a single O(n) check when the input is already sorted. Only the working array and an n-entry counter are stored, so space is O(n).",
        uses: [
            "Teaching exhaustive search and permutation generation",
            "A deterministic baseline for bogo-sort comparisons",
            "Testing permutation generators on tiny inputs",
        ],
        references: [
            "Heap, Permutations by Interchanges, The Computer Journal, 1963",
            "Knuth, The Art of Computer Programming, Vol. 4A, Section 7.2.1.2",
        ],
        workedExample:
            "For [2, 1, 3], Heap's order is [2, 1, 3], [1, 2, 3], … The second arrangement is nondecreasing, so the search stops there after two permutations.",
    },
    id: "permutation-enumeration-sort",
    name: "Permutation Enumeration Sort",
    category: "sorting",
    complexity: { time: "O(n! · n)", space: "O(n)" },
    defaultInput: [4, 2, 6, 1, 5, 3],
    visualType: "array",
    run,
    pseudocode: [
        "start: copy A and set Heap's counters c[i] ← 0",
        "generate the next permutation by swapping inside A (Heap's algorithm)",
        "if the current permutation is nondecreasing: return it",
        "otherwise advance the counters and keep generating",
        "done: the sorted permutation is found",
    ],
};

export default module;
