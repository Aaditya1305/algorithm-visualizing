/**
 * maximum-circular-subarray.ts – Maximum Circular Subarray Sum
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treats the array as a ring and finds the non-empty contiguous run with the
 * largest sum. A wrapping run is the whole ring minus a non-wrapping middle
 * piece, so the best wrapping sum is total minus the smallest subarray sum.
 * The answer is the better of that and ordinary Kadane's maximum, except when
 * every element is negative: then the empty complement would score zero and
 * the plain maximum is the only correct choice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one pass tracking both extremes
 *   Space: O(1) – four running values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The element being processed is YELLOW (comparing).
 *   - The running maximum window is GREEN (sorted).
 *   - The running minimum window is BLUE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The wrapping candidate excludes exactly one minimum-sum middle piece.
 *   - All-negative input falls back to the plain maximum.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { array?: number[] } | null) ?? {};
    const arr = task.array ?? [5, -3, 5, -2, 4];
    const n = arr.length;
    let step = 0;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: [],
            edges: [],
            description: "Empty array – the maximum circular sum is 0.",
            codeLineNumber: 0,
            layout: "array",
            meta: { answer: 0 },
        };
        return;
    }

    const total = arr.reduce((sum, value) => sum + value, 0);
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | null>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(new Map(), `Ring of ${n} values, total = ${total}.`, 0, { total });

    let maxEnd = 0;
    let maxSoFar = -Infinity;
    yield frame(new Map(), "Best non-empty run starts unset.", 1, { maxEnd, maxSoFar: null });

    let minEnd = 0;
    let minSoFar = Infinity;
    yield frame(new Map(), "Worst non-empty run starts unset.", 2, { minEnd, minSoFar: null });

    for (let i = 0; i < n; i += 1) {
        const value = arr[i] ?? 0;
        const states = new Map<number, EntityState>([[i, "comparing"]]);

        maxEnd = Math.max(value, maxEnd + value);
        yield frame(states, `maxEnd = max(${value}, previous + ${value}) = ${maxEnd}.`, 3, { maxEnd });

        maxSoFar = Math.max(maxSoFar, maxEnd);
        yield frame(new Map([[i, "sorted"]]), `Best non-wrapping run is now ${maxSoFar}.`, 4, { maxSoFar });

        minEnd = Math.min(value, minEnd + value);
        yield frame(states, `minEnd = min(${value}, previous + ${value}) = ${minEnd}.`, 5, { minEnd });

        minSoFar = Math.min(minSoFar, minEnd);
        yield frame(new Map([[i, "highlight"]]), `Smallest middle piece is now ${minSoFar}.`, 6, { minSoFar });
    }

    const wrap = maxSoFar > 0 ? total - minSoFar : -Infinity;
    yield frame(
        new Map(),
        maxSoFar > 0
            ? `Wrapping candidate = total - smallest middle = ${total} - ${minSoFar} = ${wrap}.`
            : "All values are negative, so the wrapping candidate is discarded.",
        7,
        { wrap: Number.isFinite(wrap) ? wrap : null },
    );

    const answer = Math.max(maxSoFar, wrap);
    yield frame(new Map(), `Answer = max(${maxSoFar}, ${Number.isFinite(wrap) ? wrap : "-inf"}) = ${answer}.`, 8, {
        answer,
        maxSoFar,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "On a ring, any contiguous run is either an ordinary interval or the whole ring minus one ordinary interval. So the best ring run is either Kadane's maximum or the total sum minus Kadane's minimum. The only trap is an all-negative array, where the second formula would pick the empty set and must be ignored.",
        invariants: [
            "maxEnd is the best sum of a run ending at the current index.",
            "minEnd is the worst sum of a run ending at the current index.",
            "maxSoFar and minSoFar are the best and worst seen so far.",
        ],
        correctness:
            "Every non-wrapping run is covered by maxSoFar. Every wrapping run is the complement of some middle run, so maximizing its sum means minimizing the middle, which minSoFar does. Taking the larger of the two candidates covers all non-empty ring runs. When all values are negative, total minus minSoFar is zero, matching the empty middle, so the guard keeps the non-empty maximum.",
        complexityRationale:
            "One pass updates the four running values with constant work per element. Only scalars are stored, so time is O(n) and space is O(1).",
        uses: [
            "Finding peak demand across a repeating cycle",
            "Warm-up example for Kadane-style recurrences",
            "Analyzing signal bursts that may straddle a period boundary",
        ],
        references: [
            "Bentley, Programming Pearls, Column 8",
            "Cormen et al., Introduction to Algorithms, Section 4.1",
        ],
        workedExample:
            "For [5, -3, 5, -2, 4] the total is 9, the best interval is 9, and the smallest middle piece is -3. The ring candidate is 9 - (-3) = 12, taken by the run 5, -2, 4, 5 that wraps around and skips -3.",
    },
    id: "maximum-circular-subarray",
    name: "Maximum Circular Subarray",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { array: [5, -3, 5, -2, 4] },
    visualType: "array",
    run,
    pseudocode: [
        "start: read a[0..n-1] and set total <- sum of a",
        "maxEnd <- 0, maxSoFar <- -infinity  // best non-empty run",
        "minEnd <- 0, minSoFar <- +infinity  // worst non-empty run",
        "for i <- 0 to n-1: maxEnd <- max(a[i], maxEnd + a[i])",
        "maxSoFar <- max(maxSoFar, maxEnd)",
        "minEnd <- min(a[i], minEnd + a[i])",
        "minSoFar <- min(minSoFar, minEnd)",
        "wrap <- total - minSoFar when maxSoFar > 0, else -infinity",
        "answer <- max(maxSoFar, wrap)",
    ],
};

export default module;
