/**
 * stalin-sort.ts - Stalin Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Stalin sort makes a single left-to-right pass and keeps an element only when
 * it is at least as large as the last element it kept. Everything else is
 * "eliminated" from the result. The surviving subsequence is nondecreasing by
 * construction, so the pass is linear and needs no comparisons beyond the one
 * against the running maximum. It is a joke algorithm, but it is a useful
 * teaching contrast: it produces an ordered output without producing a
 * permutation of the input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one comparison per element
 *   Space: O(n) for the surviving subsequence (O(1) if compacted in place)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being inspected is YELLOW (comparing).
 *   - Kept elements turn GREEN (sorted).
 *   - Eliminated elements turn RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not a true sort: it discards elements, so it is neither stable in the
 *     permutation sense nor a rearrangement of the input.
 *   - The output is always nondecreasing.
 *   - Deterministic and single pass.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param values The values to draw, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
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
 * The Stalin Sort generator.
 *
 * @param input The array of numbers to filter.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const arr = Array.isArray(input) ? [...(input as number[])] : [3, 1, 4, 1, 5, 9, 2, 6];

    let step = 0;
    let comparisons = 0;
    let eliminated = 0;

    const kept: boolean[] = arr.map(() => false);
    const survivors: number[] = [];

    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array - the pass keeps a nondecreasing subsequence.",
        codeLineNumber: 0,
        layout: "array",
        meta: { comparisons, eliminated },
    };
    step += 1;

    if (arr.length > 0) {
        survivors.push(arr[0] as number);
        kept[0] = true;

        for (let i = 1; i < arr.length; i += 1) {
            const value = arr[i] as number;
            const last = survivors[survivors.length - 1] as number;
            comparisons += 1;

            const inspect = new Map<number, EntityState>();
            kept.forEach((flag, index) => {
                if (flag) inspect.set(index, "sorted");
            });
            inspect.set(i, "comparing");
            yield {
                stepNumber: step,
                entities: makeBars(arr, inspect),
                edges: [],
                description: `Compare ${value} with the last kept value ${last}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { comparisons, eliminated },
            };
            step += 1;

            if (value >= last) {
                survivors.push(value);
                kept[i] = true;
                const keepStates = new Map<number, EntityState>();
                kept.forEach((flag, index) => {
                    if (flag) keepStates.set(index, "sorted");
                });
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, keepStates),
                    edges: [],
                    description: `${value} is at least ${last} - keep it.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { comparisons, eliminated },
                };
                step += 1;
            } else {
                eliminated += 1;
                kept[i] = false;
                const dropStates = new Map<number, EntityState>();
                kept.forEach((flag, index) => {
                    if (flag) dropStates.set(index, "sorted");
                });
                dropStates.set(i, "error");
                yield {
                    stepNumber: step,
                    entities: makeBars(arr, dropStates),
                    edges: [],
                    description: `${value} is smaller than ${last} - eliminate it.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { comparisons, eliminated },
                };
                step += 1;
            }
        }
    }

    const doneStates = new Map<number, EntityState>(survivors.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(survivors, doneStates),
        edges: [],
        description: `Done - ${survivors.length} element(s) survive in nondecreasing order.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { comparisons, eliminated, kept: survivors.length },
    };
}

/** The Stalin Sort module, registered with the engine. */
const module: AlgorithmModule = {
    id: "stalin-sort",
    name: "Stalin Sort",
    category: "sorting",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: [3, 1, 4, 1, 5, 9, 2, 6],
    visualType: "array",
    run,
    pseudocode: [
        "start: accept A[0] as the first surviving element",
        "for i <- 1 to n-1: compare A[i] with the last survivor",
        "if A[i] >= last survivor: append A[i] to the output",
        "otherwise: eliminate A[i] from the output",
        "done: the surviving subsequence is nondecreasing",
    ],
    education: {
        intuition:
            "Sweep the array once while tracking the largest value accepted so far. Accept an element only if it is at least that value; otherwise drop it. The accepted values can never decrease, so the result is ordered, but elements have been thrown away instead of rearranged.",
        invariants: [
            "The surviving subsequence is nondecreasing after every accepted element.",
            "Every survivor appeared in the input in the same relative order.",
        ],
        correctness:
            "When an element is accepted it is at least as large as the previous survivor, so the nondecreasing invariant is preserved. Rejected elements are never needed for the invariant; the final subsequence is therefore nondecreasing. The algorithm is not a permutation sort because rejected elements do not reappear.",
        complexityRationale:
            "The pass touches each element once and performs one comparison against the running maximum, so time is O(n). Storing survivors costs O(n) in the worst case, or O(1) extra if the array is compacted in place.",
        uses: [
            "Teaching the difference between ordering and sorting",
            "Producing a quick monotone subsequence for a demo",
            "A cautionary example of a lossy one-pass heuristic",
        ],
        references: [
            "GeeksforGeeks, Stalin Sort (esoteric sorting)",
            "CLRS, Introduction to Algorithms, Chapter 2 (insertion into an ordered sequence)",
        ],
        workedExample:
            "Start [3, 1, 4, 1, 5, 9, 2, 6]. Keep 3. Drop 1. Keep 4. Drop 1. Keep 5. Keep 9. Drop 2. Drop 6. Result [3, 4, 5, 9].",
    },
};

export default module;
