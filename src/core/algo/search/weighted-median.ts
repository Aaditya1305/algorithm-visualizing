/**
 * weighted-median.ts - Weighted Median (Weighted Quickselect)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The weighted median is the value m such that the total weight strictly below
 * m is at most half of all weight, and the total weight strictly above m is
 * also at most half. Unlike the ordinary median it accounts for how much each
 * observation matters. The search mirrors quickselect: partition the pairs
 * around a pivot value, compare the accumulated weight on each side with the
 * running half, and recurse into the only group that can still contain the
 * answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected, O(n^2) worst for an unlucky pivot
 *   Space: O(n) for the pairs (O(1) auxiliary beyond the input)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current pivot is YELLOW (pivot).
 *   - The group smaller than the pivot is PINK (highlight).
 *   - The group equal to the pivot is GREEN (sorted) once it is chosen.
 *   - The group larger than the pivot stays IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Requires nonnegative weights; zero-weight entries cannot affect the
 *     answer and are discarded.
 *   - With a large tie the median may be an interval; this module returns the
 *     lower weighted median (smallest qualifying value).
 *   - Deterministic pivot choice keeps every run reproducible.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    value: number;
    weight: number;
    origin: number;
}

/**
 * Build the array of bar entities for a list of weighted entries.
 *
 * @param entries The entries to draw, in display order.
 * @param states Optional index -> state overrides for this frame.
 * @returns An array of `VisualEntity` bars with default positions.
 */
function makeBars(entries: Entry[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return entries.map((entry, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${entry.value} (w=${entry.weight})`,
        value: entry.value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, weight: entry.weight, origin: entry.origin },
    }));
}

function totalWeight(entries: Entry[]): number {
    return entries.reduce((sum, entry) => sum + entry.weight, 0);
}

/**
 * The Weighted Median generator.
 *
 * @param input The weighted data: `{ values, weights }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; weights?: number[] } | null) ?? {};
    const rawValues = Array.isArray(task.values)
        ? (task.values as number[])
        : [5, 1, 9, 3, 7, 2, 8, 4, 6];
    const rawWeights = Array.isArray(task.weights)
        ? (task.weights as number[])
        : rawValues.map(() => 1);

    const original: Entry[] = rawValues.map((value, index) => ({
        value,
        weight: rawWeights[index] ?? 0,
        origin: index,
    }));

    let entries: Entry[] = original.filter((entry) => entry.weight > 0);
    const overall = totalWeight(entries);
    let half = overall / 2;
    let median: number | null = null;

    let step = 0;
    let partitions = 0;

    const baseStates = (): Map<number, EntityState> => new Map();

    yield {
        stepNumber: step,
        entities: makeBars(entries),
        edges: [],
        description: `Total weight ${overall}; searching for the weighted median with half = ${half}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { totalWeight: overall, half },
    };
    step += 1;

    while (entries.length > 0) {
        const pivotEntry = entries[Math.floor(entries.length / 2)] as Entry;
        const pivot = pivotEntry.value;

        const pivotStates = baseStates();
        pivotStates.set(entries.indexOf(pivotEntry), "pivot");
        yield {
            stepNumber: step,
            entities: makeBars(entries, pivotStates),
            edges: [],
            description: `Choose pivot value ${pivot} from the live set of ${entries.length} entries.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { half, pivot },
        };
        step += 1;

        const less = entries.filter((entry) => entry.value < pivot);
        const equal = entries.filter((entry) => entry.value === pivot);
        const greater = entries.filter((entry) => entry.value > pivot);
        entries = [...less, ...equal, ...greater];
        partitions += 1;

        const lessWeight = totalWeight(less);
        const equalWeight = totalWeight(equal);

        const partitionStates = baseStates();
        less.forEach((_, index) => partitionStates.set(index, "highlight"));
        equal.forEach((_, index) => partitionStates.set(less.length + index, "comparing"));
        yield {
            stepNumber: step,
            entities: makeBars(entries, partitionStates),
            edges: [],
            description: `Partition ${partitions}: left weight ${lessWeight}, equal weight ${equalWeight}, right weight ${totalWeight(greater)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { half, lessWeight, equalWeight },
        };
        step += 1;

        if (lessWeight >= half) {
            const states = baseStates();
            less.forEach((_, index) => states.set(index, "highlight"));
            yield {
                stepNumber: step,
                entities: makeBars(less, states),
                edges: [],
                description: `Left weight ${lessWeight} reaches half ${half} - continue in the smaller group.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { half, lessWeight },
            };
            step += 1;
            entries = less;
        } else if (lessWeight + equalWeight >= half) {
            median = pivot;
            const states = baseStates();
            equal.forEach((_, index) => states.set(less.length + index, "sorted"));
            yield {
                stepNumber: step,
                entities: makeBars(entries, states),
                edges: [],
                description: `The running half ${half} falls inside the ${equalWeight} weight tied at ${pivot} - median found.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { half, median: pivot },
            };
            step += 1;
            break;
        } else {
            half -= lessWeight + equalWeight;
            const states = baseStates();
            greater.forEach((_, index) => states.set(index, "highlight"));
            yield {
                stepNumber: step,
                entities: makeBars(greater, states),
                edges: [],
                description: `Left and equal weight ${lessWeight + equalWeight} is below half - shrink half to ${half} and go right.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { half, greaterWeight: totalWeight(greater) },
            };
            step += 1;
            entries = greater;
        }
    }

    const ordered = original.slice().sort((a, b) => a.value - b.value || a.origin - b.origin);
    const finalStates = new Map<number, EntityState>();
    ordered.forEach((entry, index) => {
        if (median !== null && entry.value === median) finalStates.set(index, "sorted");
    });
    yield {
        stepNumber: step,
        entities: makeBars(ordered, finalStates),
        edges: [],
        description:
            median === null
                ? "No entry has positive weight - there is no weighted median."
                : `Weighted median is ${median} with total weight ${overall}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { median, totalWeight: overall },
    };
}

/** The Weighted Median module, registered with the engine. */
const module: AlgorithmModule = {
    id: "weighted-median",
    name: "Weighted Median",
    category: "searching",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: { values: [5, 1, 9, 3, 7, 2, 8, 4, 6], weights: [1, 1, 1, 1, 1, 1, 1, 1, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "start: pair each value with its weight, half <- total weight / 2",
        "choose a pivot value from the live entries",
        "partition into less, equal, greater and sum each group's weight",
        "if weight(less) >= half: continue with the less group",
        "if weight(less) + weight(equal) >= half: the pivot is the median",
        "otherwise half <- half - weight(less) - weight(equal); continue with greater",
        "done: report the weighted median or none",
    ],
    education: {
        intuition:
            "Treat each value as occupying a slice of the number line whose size is its weight. The weighted median is the value where half the mass lies to the left and half to the right. Partitioning around a pivot tells you which side holds that balance point.",
        invariants: [
            "The answer lies inside the current group whenever the group is nonempty.",
            "The running half equals the original half minus the weight already discarded to the left.",
        ],
        correctness:
            "After partitioning, every less value is below the pivot and every greater value above it. If the less weight already reaches half, the median cannot be the pivot or anything greater, so recursing left is safe. If less plus equal reaches half, the pivot is the lower weighted median. Otherwise the balance point lies to the right and the remaining half is reduced by the discarded weight.",
        complexityRationale:
            "Each partition scans the current group once, and the group shrinks like quickselect, giving O(n) expected time with a middle pivot and O(n^2) worst case. The pairs cost O(n) space.",
        uses: [
            "Weighted quantiles in statistics",
            "Load balancing where each job has a different cost",
            "Robust estimation with observation weights",
        ],
        references: [
            "CLRS, Introduction to Algorithms, Chapter 9 (selection)",
            "Wikipedia, Weighted median",
        ],
        workedExample:
            "Values [1, 2, 3] with weights [1, 1, 5] have total weight 7 and half 3.5. The prefix weights are 1 and 2, both below 3.5, and 7 at value 3, so the weighted median is 3.",
    },
};

export default module;
