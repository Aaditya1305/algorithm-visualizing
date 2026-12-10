/**
 * shivers-sort.ts – Shivers Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shivers sort is a stable natural merge sort. It first decomposes the input
 * into maximal ascending runs, reversing strictly descending runs so every run
 * is ascending. Runs are pushed onto a stack, and a merge policy decides when
 * two runs are joined: whenever the binary level of the top run is at least the
 * binary level of the run below it, the two are merged. The level of a run is
 * floor(log2(length)). Because levels along the stack stay strictly
 * decreasing, the policy keeps merges reasonably balanced while still
 * exploiting long runs that already exist in the data.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) worst case, O(n) when the input is already ordered
 *   Space: O(n) auxiliary for the stable merge buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A run just pushed onto the stack is PINK (highlight).
 *   - The lower run in a policy check is YELLOW (comparing).
 *   - A reversed descending run flashes RED (swapped).
 *   - A merged range turns GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Stable: equal keys keep their input order through every merge.
 *   - Adaptive: ordered input becomes one run and costs a single scan.
 *   - The merge policy depends only on run lengths, never on the values.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [5, 6, 7, 2, 3, 1, 9, 8, 4, 10];

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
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

/** The binary level floor(log2(length)) used by the merge policy. */
function level(length: number): number {
    return length > 1 ? Math.floor(Math.log2(length)) : 0;
}

interface Run {
    start: number;
    end: number;
}

/**
 * The Shivers sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [...DEFAULT_INPUT];
    const n = arr.length;

    let step = 0;
    let comparisons = 0;
    let merges = 0;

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
        meta: { comparisons, merges },
    });

    yield frame(new Map(), "Initial array – Shivers sort decomposes it into natural runs.", 0);

    const runs: Run[] = [];

    /** Merge runs[index] and runs[index + 1], emitting one frame per write. */
    function* mergeAt(index: number): Generator<VisualFrame, void, unknown> {
        const left = runs[index];
        const right = runs[index + 1];
        if (!left || !right) {
            return;
        }

        const lo = left.start;
        const mid = left.end;
        const hi = right.end;
        const merged: number[] = [];
        let p = lo;
        let q = mid;

        while (p < mid && q < hi) {
            comparisons += 1;
            const leftValue = arr[p] as number;
            const rightValue = arr[q] as number;
            if (leftValue <= rightValue) {
                merged.push(leftValue);
                p += 1;
            } else {
                merged.push(rightValue);
                q += 1;
            }
        }
        while (p < mid) {
            merged.push(arr[p] as number);
            p += 1;
        }
        while (q < hi) {
            merged.push(arr[q] as number);
            q += 1;
        }

        for (let t = 0; t < merged.length; t += 1) {
            const value = merged[t] as number;
            arr[lo + t] = value;
            yield frame(
                new Map<number, EntityState>([[lo + t, "swapped"]]),
                `Merge write: ${value} moves to position ${lo + t}.`,
                4,
            );
        }

        merges += 1;
        runs.splice(index, 2, { start: lo, end: hi });

        const settled = new Map<number, EntityState>();
        for (let i = lo; i < hi; i += 1) {
            settled.set(i, "sorted");
        }
        yield frame(settled, `Merged run [${lo}, ${hi}) is sorted.`, 6);
    }

    let position = 0;
    while (position < n) {
        let end = position + 1;

        if (end < n && (arr[end] as number) < (arr[position] as number)) {
            while (end < n && (arr[end] as number) < (arr[end - 1] as number)) {
                end += 1;
            }
            for (let a = position, b = end - 1; a < b; a += 1, b -= 1) {
                const swap = arr[a] as number;
                arr[a] = arr[b] as number;
                arr[b] = swap;
            }
            const reversed = new Map<number, EntityState>();
            for (let i = position; i < end; i += 1) {
                reversed.set(i, "swapped");
            }
            yield frame(
                reversed,
                `Reversed descending run [${position}, ${end}) into ascending order.`,
                3,
            );
        } else {
            while (end < n && (arr[end] as number) >= (arr[end - 1] as number)) {
                end += 1;
            }
        }

        runs.push({ start: position, end });

        const pushed = new Map<number, EntityState>();
        for (let i = position; i < end; i += 1) {
            pushed.set(i, "highlight");
        }
        yield frame(pushed, `Push run [${position}, ${end}) of length ${end - position}.`, 1);

        while (runs.length >= 2) {
            const top = runs[runs.length - 1] as Run;
            const below = runs[runs.length - 2] as Run;
            const topLevel = level(top.end - top.start);
            const belowLevel = level(below.end - below.start);

            const policyStates = new Map<number, EntityState>();
            for (let i = below.start; i < below.end; i += 1) {
                policyStates.set(i, "comparing");
            }
            for (let i = top.start; i < top.end; i += 1) {
                policyStates.set(i, "highlight");
            }
            yield frame(
                policyStates,
                `Policy check: level(top) = ${topLevel}, level(below) = ${belowLevel}.`,
                2,
            );

            if (topLevel < belowLevel) {
                break;
            }
            yield* mergeAt(runs.length - 2);
        }

        position = end;
    }

    while (runs.length > 1) {
        yield frame(new Map(), "Input exhausted – merge the stack from the top down.", 5);
        yield* mergeAt(runs.length - 2);
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < n; i += 1) {
        done.set(i, "sorted");
    }
    yield frame(done, `Done: sorted with ${comparisons} comparisons and ${merges} merges.`, 7);
}

/** The Shivers Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "shivers-sort",
    name: "Shivers Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: decompose the array into maximal ascending or descending runs",
        "push the next run onto the stack",
        "while level(top) ≥ level(below): merge the top two runs",
        "reverse a strictly descending run so every run is ascending",
        "merge two adjacent runs with a stable two-way merge",
        "when the input is exhausted: merge the stack from the top down",
        "mark the merged range as sorted",
        "done: one run covers the whole array",
    ],
    education: {
        intuition:
            "Real data arrives in runs. Instead of forcing a fixed merge tree, Shivers sort keeps runs on a stack and merges the top two whenever their binary levels stop decreasing. The level test keeps the stack short and the merges balanced, while long natural runs still pay off.",
        invariants: [
            "Every run on the stack is ascending.",
            "The stack lengths, read from bottom to top, have strictly decreasing binary levels except possibly the top pair.",
            "The runs tile exactly the prefix of the array processed so far.",
        ],
        correctness:
            "Reversing a strictly descending run produces the same multiset in ascending order. Each merge combines two adjacent ascending runs into one ascending run, preserving stability because the left run wins ties. The policy only chooses which adjacent pair to merge, and every iteration reduces the number of runs by one, so eventually one run covers the array.",
        complexityRationale:
            "A merge of runs with total length m costs O(m). The level policy bounds the stack height by O(log n) and gives the usual merge-sort recurrence up to a constant factor, so the total merge cost is O(n log n) worst case. Already ordered input forms a single run and costs O(n). The merge buffer is at most n elements, so auxiliary space is O(n).",
        uses: [
            "Stable general-purpose sorting with natural runs",
            "Teaching how merge policies trade adaptivity against balance",
            "Data with long ascending or descending stretches",
        ],
        references: [
            "Shivers, O., The Shivers sorting algorithm, 1999 (unpublished notes)",
            "Jugé, V., Strategies for Stable Merge Sorting, 2019",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2.4 (merging)",
        ],
        workedExample:
            "For [5, 6, 7, 2, 3, 1, 9, 8, 4, 10] the runs are [5,6,7], [2,3], [1], [8,9] after reversing 9,8, and [4,10]. Levels are 1, 1, 0, 1, 1. Pushing [2,3] gives top level 1 ≥ below level 1, so [5,6,7] and [2,3] merge. The policy keeps merging while the top level is at least the level below, then drains the stack at the end.",
    },
};

export default module;
