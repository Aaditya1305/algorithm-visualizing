/**
 * ducci-sequence.ts - The Ducci Sequence (difference game).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start with a tuple of four nonnegative integers. Replace it by the absolute
 * differences of adjacent entries, wrapping around from the last entry to the
 * first. Repeat. For four numbers the process always reaches a cycle, and in
 * fact always reaches (0, 0, 0, 0). A set of visited tuples detects any cycle
 * so the run can stop honestly even for other tuple lengths.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) per tuple
 *   Space: O(steps) for the recorded tuples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the current tuple.
 *   - Changed entries are YELLOW (comparing).
 *   - The final tuple is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every entry stays nonnegative and bounded by the initial maximum.
 *   - For length 4 the only cycle reachable is the all-zero tuple.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One bar per entry of the tuple. */
function bars(tuple: number[], changed = -1, done = false): VisualEntity[] {
    return tuple.map((value, index) => {
        const state: EntityState = done
            ? "sorted"
            : index === changed
              ? "comparing"
              : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The next tuple: adjacent absolute differences, wrapping around. */
function difference(tuple: number[]): number[] {
    return tuple.map((value, index) => Math.abs(value - (tuple[(index + 1) % tuple.length] ?? 0)));
}

/**
 * The Ducci generator.
 *
 * @param input `{ values }` - the starting tuple.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[] } | null) ?? {};
    const raw = Array.isArray(task.values) ? task.values : [1, 3, 5, 7];
    const tuple = raw
        .slice(0, 4)
        .map((value) => (typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0));
    while (tuple.length < 4) tuple.push(0);

    const seen = new Set<string>();
    const history: number[][] = [];
    let step = 0;

    // Frame 0: the starting tuple.
    yield {
        stepNumber: step,
        entities: bars(tuple),
        edges: [],
        description: `Ducci starts from (${tuple.join(", ")}).`,
        codeLineNumber: 0,
        layout: "array",
        meta: { tuple: [...tuple], steps: 0, distinct: 0 },
    };
    step += 1;

    let current = [...tuple];
    let guard = 0;
    while (guard < 100) {
        const key = current.join(",");
        const zero = current.every((value) => value === 0);

        // Loop condition.
        yield {
            stepNumber: step,
            entities: bars(current),
            edges: [],
            description: zero
                ? `(${current.join(", ")}) is all zeros, so the process stops.`
                : seen.has(key)
                  ? `(${current.join(", ")}) was seen before, so a cycle closes.`
                  : `Check (${current.join(", ")}): not zero and not seen yet.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { tuple: [...current], steps: guard, distinct: seen.size, zero, repeated: seen.has(key) },
        };
        step += 1;

        if (zero || seen.has(key)) break;

        // Record the state.
        seen.add(key);
        history.push([...current]);
        yield {
            stepNumber: step,
            entities: bars(current),
            edges: [],
            description: `Record (${current.join(", ")}); ${seen.size} state(s) seen so far.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { tuple: [...current], steps: guard, distinct: seen.size },
        };
        step += 1;

        const next = difference(current);

        // Compute the differences.
        yield {
            stepNumber: step,
            entities: bars(next, 0),
            edges: [],
            description: `Differences: (${next.join(", ")}).`,
            codeLineNumber: 3,
            layout: "array",
            meta: { tuple: [...current], next: [...next], steps: guard, distinct: seen.size },
        };
        step += 1;

        // Adopt the new tuple.
        current = next;
        guard += 1;
        yield {
            stepNumber: step,
            entities: bars(current, 0),
            edges: [],
            description: `Tuple becomes (${current.join(", ")}).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { tuple: [...current], steps: guard, distinct: seen.size },
        };
        step += 1;
    }

    const zero = current.every((value) => value === 0);
    const key = current.join(",");

    // Final summary.
    yield {
        stepNumber: step,
        entities: bars(current, -1, true),
        edges: [],
        description: zero
            ? `Reached the zero tuple after ${guard} step(s).`
            : `Stopped at (${current.join(", ")}) after ${guard} step(s); repeated = ${seen.has(key)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { tuple: [...current], steps: guard, zero, distinct: seen.size, history: history.map((t) => [...t]) },
    };
}

/** The Ducci module, registered with the engine. */
const module: AlgorithmModule = {
    id: "ducci-sequence",
    name: "Ducci Sequence",
    category: "math",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { values: [1, 3, 5, 7] },
    visualType: "array",
    run,
    pseudocode: [
        "start with a 4-tuple and an empty set of seen states",
        "while the tuple is not all zeros and is not in the set:",
        "record the tuple in the set",
        "next ← (|a-b|, |b-c|, |c-d|, |d-a|)",
        "tuple ← next",
        "done: report the terminal tuple and the step count",
    ],
    education: {
        intuition:
            "Ducci repeatedly replaces four numbers by the gaps between neighbors on a circle. The values can bounce around, but the largest entry never increases, and for four numbers the game is known to collapse to all zeros.",
        invariants: [
            "Every entry is a nonnegative integer bounded by the largest entry of the starting tuple.",
            "The recorded set contains exactly the tuples already processed.",
            "The next tuple is always the cyclic adjacent-difference tuple.",
        ],
        correctness:
            "The next tuple is computed directly from the definition, and the set is updated before the transition, so a repeated tuple is recognized exactly. Termination follows from the bound on entries together with cycle detection: a finite state space plus a deterministic map means the orbit must eventually repeat or reach zero.",
        complexityRationale:
            "Each step does constant work for a fixed tuple length, and storing the visited tuples costs one entry per step, so both time and space are proportional to the number of steps.",
        uses: [
            "Illustrating finite dynamical systems and cycle detection",
            "Recreational number theory and olympiad problems",
            "Teaching invariants and termination arguments",
        ],
        references: [
            "Ducci, as popularized in Italian mathematical circles in the 1930s",
            "Breuer, Ducci Sequences and the Game of Four Numbers, 1999",
            "Sloane, OEIS A038555 and related Ducci entries",
        ],
        workedExample:
            "From (1, 3, 5, 7): the gaps are (2, 2, 2, 6), then (0, 0, 4, 4), then (0, 4, 0, 4), then (4, 4, 4, 4), and finally (0, 0, 0, 0).",
    },
};

export default module;
