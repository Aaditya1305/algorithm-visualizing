/**
 * k-sorted-array-sort.ts – Sorting a K-Sorted Array
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An array is k-sorted when every element is at most k positions away from
 * where it belongs in sorted order. Then the smallest unplaced element is
 * always inside a window of k + 1 positions, so a min-heap holding that window
 * can emit the output left to right: extract the minimum, write it, and push the
 * next value that enters the window. The result is O(n log k) instead of
 * O(n log n). If the promise does not hold, the module detects it and finishes
 * with insertion sort so the output is still correct.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log k) when the input is k-sorted, O(n²) worst case otherwise
 *   Space: O(k) for the heap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sliding window is YELLOW (comparing); its minimum is PINK (pivot).
 *   - The position just written flashes RED (swapped).
 *   - The finalized prefix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - In place: the working array is reused for the output.
 *   - Correct for every input because of the insertion-sort fallback.
 *   - The heap never holds more than k + 1 values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [4, 1, 3, 2, 7, 5, 6, 9, 8, 10];

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The working array, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine.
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
 * The K-Sorted Array Sort generator.
 *
 * @param input A number array, or an object `{ values, k }` to set the window.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = input as { values?: unknown; k?: unknown } | unknown[] | null;

    let values: number[];
    let k: number;
    if (Array.isArray(raw)) {
        values = [...(raw as number[])];
        k = Math.max(1, Math.floor(Math.sqrt(values.length)));
    } else {
        values =
            raw && Array.isArray(raw.values) ? [...(raw.values as number[])] : [...DEFAULT_INPUT];
        k =
            raw && typeof raw.k === "number"
                ? Math.max(0, Math.floor(raw.k))
                : Math.max(1, Math.floor(Math.sqrt(values.length)));
    }

    const a = [...values];
    const n = a.length;
    const heap: number[] = [];

    let step = 0;
    let comparisons = 0;
    let cursor = 0;
    let fallback = false;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(a, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { comparisons, heapSize: heap.length, k, cursor, fallback },
    });

    const push = (value: number): void => {
        heap.push(value);
        let index = heap.length - 1;
        while (index > 0) {
            const parent = (index - 1) >> 1;
            comparisons += 1;
            if ((heap[parent] as number) <= (heap[index] as number)) {
                break;
            }
            const swap = heap[parent] as number;
            heap[parent] = heap[index] as number;
            heap[index] = swap;
            index = parent;
        }
    };

    const pop = (): number => {
        const top = heap[0] as number;
        const last = heap.pop() as number;
        if (heap.length > 0) {
            heap[0] = last;
            let index = 0;
            for (;;) {
                const left = 2 * index + 1;
                const right = left + 1;
                let best = index;
                if (left < heap.length) {
                    comparisons += 1;
                    if ((heap[left] as number) < (heap[best] as number)) {
                        best = left;
                    }
                }
                if (right < heap.length) {
                    comparisons += 1;
                    if ((heap[right] as number) < (heap[best] as number)) {
                        best = right;
                    }
                }
                if (best === index) {
                    break;
                }
                const swap = heap[index] as number;
                heap[index] = heap[best] as number;
                heap[best] = swap;
                index = best;
            }
        }
        return top;
    };

    /** Paint the finalized prefix, the window, and an optional focal index. */
    const windowStates = (focal: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < cursor; i += 1) {
            states.set(i, "sorted");
        }
        for (let i = cursor; i < Math.min(cursor + k + 1, n); i += 1) {
            states.set(i, "comparing");
        }
        if (focal >= 0 && focal < n) {
            states.set(focal, "pivot");
        }
        return states;
    };

    yield frame(new Map(), `Start with window size k = ${k}.`, 0);

    const initial = Math.min(k + 1, n);
    for (let i = 0; i < initial; i += 1) {
        push(a[i] as number);
        yield frame(windowStates(i), `Seed the heap with ${a[i]} from position ${i}.`, 1);
    }

    for (let i = 0; i < n; i += 1) {
        cursor = i;
        const minimum = heap[0] as number;
        let focal = i;
        for (let j = i; j < Math.min(i + k + 1, n); j += 1) {
            if (a[j] === minimum) {
                focal = j;
                break;
            }
        }
        yield frame(
            windowStates(focal),
            `Extract the smallest value ${minimum} from the window.`,
            2,
        );

        const extracted = pop();
        a[i] = extracted;
        const written = windowStates(-1);
        written.set(i, "swapped");
        yield frame(written, `Write ${extracted} to position ${i}.`, 3);

        const entering = i + k + 1;
        if (entering < n) {
            cursor = i + 1;
            push(a[entering] as number);
            yield frame(
                windowStates(entering),
                `Push ${a[entering]} from position ${entering} into the heap.`,
                4,
            );
        }
    }

    const sorted = a.every((value, index) => index === 0 || value >= (a[index - 1] as number));
    fallback = !sorted;
    if (sorted) {
        cursor = n;
        yield frame(
            windowStates(-1),
            "Promise check: the k-window guarantee held, so the output is sorted.",
            5,
        );
    } else {
        yield frame(windowStates(-1), "Promise check failed: finish with insertion sort.", 5);
        for (let i = 1; i < n; i += 1) {
            const key = a[i] as number;
            let j = i - 1;
            while (j >= 0 && (a[j] as number) > key) {
                a[j + 1] = a[j] as number;
                const states = new Map<number, EntityState>();
                for (let p = 0; p <= i; p += 1) {
                    states.set(p, "sorted");
                }
                states.set(j + 1, "swapped");
                yield frame(states, `Fallback: shift ${a[j]} right for ${key}.`, 5);
                j -= 1;
            }
            a[j + 1] = key;
            const states = new Map<number, EntityState>();
            for (let p = 0; p <= i; p += 1) {
                states.set(p, "sorted");
            }
            states.set(j + 1, "swapped");
            yield frame(states, `Fallback: place ${key} at position ${j + 1}.`, 5);
        }
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        done.set(i, "sorted");
    }
    yield frame(done, `Done: the array is sorted with ${comparisons} comparisons.`, 6);
}

/** The K-Sorted Array Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "k-sorted-array-sort",
    name: "K-Sorted Array Sort",
    category: "sorting",
    complexity: { time: "O(n log k)", space: "O(k)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: read the window size k",
        "fill a min-heap with the first k+1 values",
        "extract the smallest value from the heap",
        "write it to the next output position",
        "push the next input value into the heap",
        "if the k-sorted promise failed: finish with insertion sort",
        "done: the array is sorted",
    ],
    education: {
        intuition:
            "If no element is more than k slots from home, then the next output element must already be in the window of k + 1 positions starting at the write cursor. A min-heap over that window answers 'what is next?' in O(log k), and the window slides one step per output.",
        invariants: [
            "Before writing position i, the heap contains every not-yet-written element from positions i through i + k.",
            "The finalized prefix [0, i) is sorted and holds the i smallest values.",
            "The heap never holds more than k + 1 values.",
        ],
        correctness:
            "Under the k-sorted promise, the smallest unplaced value lies within the window, so the heap minimum is the true next value. Writing it and inserting the element that enters the window preserves the invariant. After n steps the array is sorted. When the promise fails the check detects it, and insertion sort is correct on any input.",
        complexityRationale:
            "Each of the n positions performs one heap extraction and at most one insertion, each O(log(k + 1)), giving O(n log k) time and O(k) heap space. Building the initial heap is O(k). The fallback insertion sort is O(n²) and runs only when the promise is violated.",
        uses: [
            "Sorting streams where records arrive almost in order",
            "Reordering results from a distributed merge with bounded jitter",
            "Event processing where timestamps are locally out of order",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.3 (priority queues)",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 6 (heaps)",
            "Sedgewick and Wayne, Algorithms, Chapter 2 (sorting with a bounded heap)",
        ],
        workedExample:
            "For k = 2, the input [2, 1, 4, 3, 6, 5] is 2-sorted. Seed the heap with 2, 1, 4, extract 1, write it, and push 3. The heap now holds 2, 3, 4; extract 2 and push 6. Continuing emits 3, 4, 5, 6, so the output is fully sorted after one linear pass.",
    },
};

export default module;
