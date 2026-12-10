/**
 * two-way-insertion-sort.ts – Two-Way Insertion Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two-way insertion sort is Knuth's deque-style refinement of straight
 * insertion. The sorted run lives inside an output buffer that is about twice
 * the input size, initially with the first key in the middle. For each new key
 * a binary search locates its insertion point, and room is opened by shifting
 * whichever side of the run is shorter: all smaller keys move one slot left, or
 * all larger keys move one slot right. Because the run can grow in both
 * directions, the average number of shifts is roughly half that of ordinary
 * insertion sort, while the comparison count drops to O(n log n).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) worst case from shifting, O(n log n) comparisons
 *   Space: O(n) for the output buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The middle probed by binary search is YELLOW (comparing).
 *   - The whole run turns PINK (highlight) when a side is chosen.
 *   - The key just placed flashes RED (swapped).
 *   - The finished run turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: equal keys are inserted after their equals.
 *   - Online: each key is placed before the next one is read.
 *   - The output buffer acts as a circular deque, though this lesson shows the
 *     contiguous run in order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [27, 35, 43, 31, 29, 33];

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The sorted run, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine.
 */
function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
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
 * The Two-Way Insertion Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const values = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = values.length;
    const buffer: number[] = new Array(2 * n + 1).fill(0);

    let lo = n;
    let hi = n - 1;

    let step = 0;
    let comparisons = 0;
    let shifts = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => {
        const runValues = hi >= lo ? buffer.slice(lo, hi + 1) : [];
        return {
            stepNumber: step++,
            entities: makeBars(runValues, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { comparisons, shifts, lo, hi },
        };
    };

    yield frame("The output buffer starts empty, centered in the middle.", 0);

    if (n === 0) {
        yield frame("Empty input – there is nothing to insert.", 0);
        yield frame("Done: the sorted run is empty.", 6);
        return;
    }

    buffer[n] = values[0] as number;
    lo = n;
    hi = n;
    yield frame(`Place the first key ${values[0]} in the middle of the buffer.`, 0);

    for (let i = 1; i < n; i += 1) {
        const key = values[i] as number;
        yield frame(`Read the next key ${key}; binary-search the sorted run for its place.`, 1);

        let left = lo;
        let right = hi + 1;
        while (left < right) {
            const mid = (left + right) >> 1;
            comparisons += 1;
            const probe = buffer[mid] as number;
            yield frame(
                `Probe ${probe} at buffer position ${mid}: is it ≤ ${key}?`,
                2,
                new Map<number, EntityState>([[mid - lo, "comparing"]]),
            );
            if (probe <= key) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }

        const place = left;
        const leftCost = place - lo;
        const rightCost = hi - place + 1;
        const runStates = new Map<number, EntityState>();
        for (let j = lo; j <= hi; j += 1) {
            runStates.set(j - lo, "highlight");
        }
        yield frame(
            `Insertion point ${place}: shift ${leftCost} slots left or ${rightCost} slots right.`,
            3,
            runStates,
        );

        if (leftCost <= rightCost) {
            for (let j = lo; j < place; j += 1) {
                buffer[j - 1] = buffer[j] as number;
                shifts += 1;
            }
            lo -= 1;
            buffer[place - 1] = key;
            yield frame(
                `Shift the shorter left side and place ${key}.`,
                4,
                new Map<number, EntityState>([[place - 1 - lo, "swapped"]]),
            );
        } else {
            for (let j = hi; j >= place; j -= 1) {
                buffer[j + 1] = buffer[j] as number;
                shifts += 1;
            }
            hi += 1;
            buffer[place] = key;
            yield frame(
                `Shift the shorter right side and place ${key}.`,
                5,
                new Map<number, EntityState>([[place - lo, "swapped"]]),
            );
        }
    }

    const done = new Map<number, EntityState>();
    for (let j = lo; j <= hi; j += 1) {
        done.set(j - lo, "sorted");
    }
    yield frame(
        `Done: the run is sorted with ${comparisons} comparisons and ${shifts} shifts.`,
        6,
        done,
    );
}

/** The Two-Way Insertion Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "two-way-insertion-sort",
    name: "Two-Way Insertion Sort",
    category: "sorting",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: place the first key in the middle of the output buffer",
        "take the next key and find its insertion point with binary search",
        "compare the middle of the search range with the key",
        "choose the shorter side to shift: left cost versus right cost",
        "shift the smaller elements left and place the key",
        "shift the larger elements right and place the key",
        "done: read the sorted run from left to right",
    ],
    education: {
        intuition:
            "Ordinary insertion sort always shifts the larger elements right. Two-way insertion puts the run in the middle of a roomy buffer, so it can instead shift the smaller elements left. Picking the shorter side roughly halves the movement, and binary search finds the slot without scanning.",
        invariants: [
            "The buffer segment [lo, hi] holds exactly the keys read so far, in nondecreasing order.",
            "Every slot outside [lo, hi] is free for the run to grow into.",
            "The key is placed after all equal keys, so equal keys keep their input order.",
        ],
        correctness:
            "Binary search returns the first position whose value exceeds the key, which is exactly where an upper-bound insertion belongs. Shifting one side by one slot preserves the run's order and frees the insertion slot. Since the run is sorted before and after each insertion, induction over the input gives a sorted run at the end.",
        complexityRationale:
            "Each insertion performs O(log n) comparisons but may shift O(n) elements, so the total is O(n²) time in the worst case and O(n log n) comparisons. The buffer has 2n + 1 slots, giving O(n) space. On random input the shorter-side rule makes the expected shift count about n²/4, half of straight insertion.",
        uses: [
            "Teaching how extra space can trade against data movement",
            "Online sorting where the sorted prefix must stay contiguous",
            "Illustrating binary search inside an insertion loop",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.1 (two-way insertion)",
            "Sedgewick and Wayne, Algorithms, Chapter 2 (insertion sort)",
            "Wirth, Algorithms and Data Structures, Chapter 2 (insertion methods)",
        ],
        workedExample:
            "For [27, 35, 43, 31, 29, 33] the run begins as [27]. Inserting 35 and 43 shifts the right side each time, giving [27,35,43]. Inserting 31 finds the slot before 35; the left side is shorter, so 27 moves left and the run becomes [27,31,35,43]. Inserting 29 shifts left again, and inserting 33 shifts the shorter right side, ending at [27,29,31,33,35,43].",
    },
};

export default module;
