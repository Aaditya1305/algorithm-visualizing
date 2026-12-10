/**
 * euclidean-rhythm.ts - Euclidean Rhythms.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Spread k onsets over n steps as evenly as possible. The classic technique,
 * due to Bjorklund by way of the Euclidean algorithm, produces the same
 * necklace as the floor-difference rule used here: step i is an onset exactly
 * when floor((i+1)·k/n) exceeds floor(i·k/n). That is the same even spacing
 * the Euclidean algorithm discovers by repeatedly subtracting remainders.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per step, filled in left to right.
 *   - Onsets are GREEN (sorted); rests are gray (unvisited).
 *   - The step being decided is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exactly k cells are onsets.
 *   - Any two cyclic gaps between onsets differ by at most one.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One cell per step decided so far. */
function cells(pattern: number[], active = -1): VisualEntity[] {
    return pattern.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: value === 1 ? "1" : "0",
        value,
        state: (index === active ? "comparing" : value === 1 ? "sorted" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Euclidean Rhythm generator.
 *
 * @param input `{ onsets, steps }` - k onsets over n steps.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { onsets?: number; steps?: number } | null) ?? {};
    const steps =
        typeof task.steps === "number" && Number.isFinite(task.steps)
            ? Math.max(1, Math.min(32, Math.trunc(task.steps)))
            : 8;
    const onsets =
        typeof task.onsets === "number" && Number.isFinite(task.onsets)
            ? Math.max(0, Math.min(steps, Math.trunc(task.onsets)))
            : Math.min(3, steps);

    const pattern: number[] = [];
    let step = 0;

    // Frame 0: the request.
    yield {
        stepNumber: step,
        entities: cells(pattern),
        edges: [],
        description: `Spread ${onsets} onset(s) over ${steps} step(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { onsets, steps, pattern: [...pattern] },
    };
    step += 1;

    for (let i = 0; i < steps; i += 1) {
        // Loop header.
        yield {
            stepNumber: step,
            entities: cells(pattern),
            edges: [],
            description: `Step ${i} of ${steps - 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { onsets, steps, i, pattern: [...pattern] },
        };
        step += 1;

        const before = Math.floor((i * onsets) / steps);

        // Lower boundary.
        yield {
            stepNumber: step,
            entities: cells(pattern),
            edges: [],
            description: `before = floor(${i}·${onsets}/${steps}) = ${before}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { onsets, steps, i, before, pattern: [...pattern] },
        };
        step += 1;

        const after = Math.floor(((i + 1) * onsets) / steps);

        // Upper boundary.
        yield {
            stepNumber: step,
            entities: cells(pattern),
            edges: [],
            description: `after = floor(${i + 1}·${onsets}/${steps}) = ${after}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { onsets, steps, i, before, after, pattern: [...pattern] },
        };
        step += 1;

        pattern.push(after > before ? 1 : 0);

        // Decide the step.
        yield {
            stepNumber: step,
            entities: cells(pattern, pattern.length - 1),
            edges: [],
            description: after > before ? `after > before, so step ${i} is an onset.` : `after = before, so step ${i} is a rest.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { onsets, steps, i, before, after, pattern: [...pattern] },
        };
        step += 1;
    }

    // Final summary.
    yield {
        stepNumber: step,
        entities: cells(pattern),
        edges: [],
        description: `Pattern ${pattern.join("")} has ${pattern.filter((value) => value === 1).length} onset(s).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { onsets, steps, pattern: [...pattern], onsetsPlaced: pattern.filter((value) => value === 1).length },
    };
}

/** The Euclidean Rhythm module, registered with the engine. */
const module: AlgorithmModule = {
    id: "euclidean-rhythm",
    name: "Euclidean Rhythm",
    category: "math",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { onsets: 3, steps: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "given k onsets and n steps, start with an empty pattern",
        "for i = 0 to n-1:",
        "before ← floor(i·k / n)",
        "after ← floor((i+1)·k / n)",
        "if after > before append an onset, else append a rest",
        "done: the pattern has k onsets spread as evenly as possible",
    ],
    education: {
        intuition:
            "Think of walking around a circle of n steps while the onsets accumulate fractionally. Each step crosses an integer boundary exactly when an onset is due, so the onsets land as far apart as the arithmetic allows. This is the same interleaving the Euclidean algorithm finds when it repeatedly subtracts the smaller of two counts from the larger.",
        invariants: [
            "After i steps the pattern contains floor(i·k/n) onsets.",
            "Exactly k onsets are placed after all n steps.",
            "The onsets are spaced with cyclic gaps that differ by at most one.",
        ],
        correctness:
            "At step i the number of onsets that should have appeared is floor((i+1)·k/n) by the cumulative-count invariant, and the number already placed is floor(i·k/n). Adding an onset exactly when the two differ places every onset at the moment its cumulative count increases, so the final pattern has k onsets and is maximally even.",
        complexityRationale:
            "One pass over the n steps does constant arithmetic per step, and the pattern stores one entry per step, so both time and space are linear.",
        uses: [
            "Generating musical rhythms and drum patterns",
            "Distributing events evenly in scheduling and graphics",
            "Teaching the connection between Euclid's algorithm and rhythm",
        ],
        references: [
            "Toussaint, The Euclidean Algorithm Generates Traditional Musical Rhythms, BRIDGES, 2005",
            "Bjorklund, A Method for Generating Rhythms with a Given Number of Beats, 2003",
        ],
        workedExample:
            "With k = 3 and n = 8: before/after pairs are (0,0), (0,0), (0,1), (1,1), (1,1), (1,2), (2,2), (2,3). Onsets appear at steps 2, 5 and 7, giving 00100101, with gaps 3, 2 and 3.",
    },
};

export default module;
