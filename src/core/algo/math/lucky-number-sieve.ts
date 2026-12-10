/**
 * lucky-number-sieve.ts - The Lucky Number Sieve.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start with the odd numbers 1, 3, 5, 7, ... . The second survivor is 3, so
 * delete every third survivor. The next survivor is 7, so delete every seventh
 * survivor. The next is 9, so delete every ninth, and so on. The numbers that
 * survive forever are the lucky numbers, so named because they emerge from a
 * sieve that is structurally like the Sieve of Eratosthenes but deletes by
 * position instead of by divisibility.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) in practice for a limit n
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Cells are the odd numbers up to the limit.
 *   - The pivot whose value drives the pass is YELLOW (comparing).
 *   - Numbers deleted so far are RED (swapped).
 *   - Final survivors are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every lucky number is odd.
 *   - The sieve deletes by counting, never by testing divisibility.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The sieve limit used when no input is provided. */
const DEFAULT_LIMIT = 50;

/** All odd numbers from 1 to the limit. */
function oddNumbers(limit: number): number[] {
    const out: number[] = [];
    for (let value = 1; value <= limit; value += 2) out.push(value);
    return out;
}

/**
 * Build the cell grid for the odd numbers.
 *
 * @param numbers The full odd-number list.
 * @param removed Numbers deleted in some pass.
 * @param states Optional per-number state overrides.
 */
function makeCells(
    numbers: number[],
    removed: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cols = 10;
    return numbers.map((value, index) => ({
        id: `cell-${value}`,
        type: "cell" as const,
        label: String(value),
        value,
        state: states.get(value) ?? (removed.has(value) ? "swapped" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: Math.floor(index / cols), col: index % cols },
    }));
}

/**
 * The Lucky Number Sieve generator.
 *
 * @param input `{ limit }` - the upper bound.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { limit?: number } | null) ?? {};
    const limit =
        typeof task.limit === "number" && Number.isFinite(task.limit)
            ? Math.max(3, Math.min(200, Math.trunc(task.limit)))
            : DEFAULT_LIMIT;

    const numbers = oddNumbers(limit);
    const removed = new Set<number>();
    let survivors = [...numbers];
    let pivotIndex = 1;
    let step = 0;

    // Frame 0: the odd numbers.
    yield {
        stepNumber: step,
        entities: makeCells(numbers, removed),
        edges: [],
        description: `Lucky sieve up to ${limit}: start from the ${numbers.length} odd numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { survivors: [...survivors], removed: 0, pivot: null },
    };
    step += 1;

    while (pivotIndex < survivors.length) {
        const pivot = survivors[pivotIndex] ?? 0;
        if (pivot > survivors.length) break;

        // Choose the pivot.
        yield {
            stepNumber: step,
            entities: makeCells(numbers, removed, new Map([[pivot, "comparing" as EntityState]])),
            edges: [],
            description: `Pivot ${pivot} at position ${pivotIndex + 1}; delete every ${pivot}-th survivor.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { survivors: [...survivors], removed: removed.size, pivot },
        };
        step += 1;

        // Loop condition.
        yield {
            stepNumber: step,
            entities: makeCells(numbers, removed, new Map([[pivot, "comparing" as EntityState]])),
            edges: [],
            description: `${pivot} is at most the ${survivors.length} survivors, so the pass runs.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { survivors: [...survivors], removed: removed.size, pivot, length: survivors.length },
        };
        step += 1;

        const marked = new Set<number>();
        for (let position = pivot - 1; position < survivors.length; position += pivot) {
            const victim = survivors[position];
            if (victim === undefined) break;
            marked.add(victim);
            removed.add(victim);

            // One deletion.
            yield {
                stepNumber: step,
                entities: makeCells(numbers, removed, new Map([[pivot, "comparing" as EntityState]])),
                edges: [],
                description: `Delete ${victim} (survivor position ${position + 1}).`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { survivors: [...survivors], removed: removed.size, pivot, victim },
            };
            step += 1;
        }

        survivors = survivors.filter((value) => !marked.has(value));

        // Compact the list.
        yield {
            stepNumber: step,
            entities: makeCells(numbers, removed, new Map([[pivot, "sorted" as EntityState]])),
            edges: [],
            description: `Removed ${marked.size} number(s); ${survivors.length} survivors remain.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { survivors: [...survivors], removed: removed.size, pivot },
        };
        step += 1;

        pivotIndex += 1;

        // Advance the pivot.
        yield {
            stepNumber: step,
            entities: makeCells(numbers, removed),
            edges: [],
            description: `Advance to the next pivot at position ${pivotIndex + 1}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { survivors: [...survivors], removed: removed.size, nextPivot: survivors[pivotIndex] ?? null },
        };
        step += 1;
    }

    const luckyStates = new Map<number, EntityState>();
    for (const value of survivors) luckyStates.set(value, "sorted");

    // Final summary.
    yield {
        stepNumber: step,
        entities: makeCells(numbers, removed, luckyStates),
        edges: [],
        description: `${survivors.length} lucky numbers up to ${limit}: ${survivors.join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { survivors: [...survivors], removed: removed.size, count: survivors.length },
    };
}

/** The Lucky Number Sieve module, registered with the engine. */
const module: AlgorithmModule = {
    id: "lucky-number-sieve",
    name: "Lucky Number Sieve",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { limit: DEFAULT_LIMIT },
    visualType: "grid",
    run,
    pseudocode: [
        "list the odd numbers 1, 3, 5, ... up to the limit",
        "i ← 1, pointing at the second survivor",
        "while i < length and survivors[i] ≤ length:",
        "step ← survivors[i]; mark every step-th survivor",
        "delete the marked numbers and compact the list",
        "i ← i + 1",
        "done: the survivors are the lucky numbers",
    ],
    education: {
        intuition:
            "The lucky sieve looks like the prime sieve but counts instead of dividing. The first pass keeps the odd numbers. The second pass uses 3 to delete every third survivor, which also throws away some numbers that are not multiples of 3. Each pass uses the next survivor as its stride.",
        invariants: [
            "The survivors are always a subsequence of the odd numbers.",
            "After the pass driven by p, no survivor sits at a position divisible by p in the pre-pass list.",
            "The pivot index always points at the smallest survivor not yet used as a stride.",
        ],
        correctness:
            "Each pass deletes exactly the positions that are multiples of the current stride, counted among the current survivors, which is the defining rule of the lucky sieve. A stride larger than the list length cannot delete anything, and later strides are even larger while the list only shrinks, so stopping there is safe. The remaining numbers are exactly those never deleted, the lucky numbers.",
        complexityRationale:
            "The first pass removes about a third of the list, the next a seventh, and so on; the total work is dominated by a harmonic-like sum, giving roughly O(n log n) time. The survivor list and the removed set each use linear space.",
        uses: [
            "Comparing positional sieves with divisibility sieves",
            "Number theory demonstrations and sequence study",
            "Teaching in-place filtering and list compaction",
        ],
        references: [
            "Gardner, Mathematical Circles, 1966 (popularized lucky numbers)",
            "Hawkins and Briggs, The Lucky Number Theorem, 1957",
            "Sloane, OEIS A000959, the lucky numbers",
        ],
        workedExample:
            "Up to 50 the odds are sieved by stride 3 (removing 5, 11, 17, ...), then by 7 (removing 19 and 39), then by 9 (removing 27), then by 13 (removing 45). The survivors are 1, 3, 7, 9, 13, 15, 21, 25, 31, 33, 37, 43, 49.",
    },
};

export default module;
