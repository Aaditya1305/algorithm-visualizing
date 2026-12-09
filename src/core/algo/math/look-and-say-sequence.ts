/**
 * look-and-say-sequence.ts - The Look-and-Say Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Start with the string "1". To get the next term, read the current term left
 * to right and describe each maximal run of equal digits by its length
 * followed by the digit itself. So "1" becomes "11", then "21", then "1211",
 * then "111221", and so on. The sequence never dies out and the terms grow
 * roughly like the constant raised to n, where the constant is Conway's
 * cosmological constant, about 1.3036.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) per term, where L is the length of the current term
 *   Space: O(L)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the current term, one cell per digit.
 *   - Row 1 shows the term being assembled, one cell per emitted digit.
 *   - The run being read is YELLOW (comparing).
 *   - Finished terms are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only the digits 1, 2 and 3 ever appear after the first term.
 *   - The length multiplies by a fixed constant per term asymptotically.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build one row of digit cells.
 *
 * @param term The digit string to display.
 * @param row Grid row (0 for the current term, 1 for the next term).
 * @param activeIndex Index of the run head being read, or -1.
 * @returns Cell entities carrying row/col metadata.
 */
function termCells(term: string, row: number, activeIndex = -1): VisualEntity[] {
    return term.split("").map((digit, index) => ({
        id: `row-${row}-cell-${index}`,
        type: "cell" as const,
        label: digit,
        value: digit,
        state: (index === activeIndex ? "comparing" : "unvisited") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col: index },
    }));
}

/** Stack the current term above the term being assembled. */
function rows(current: string, next: string, activeIndex = -1): VisualEntity[] {
    return [...termCells(current, 0, activeIndex), ...termCells(next, 1)];
}

/** One description pass: replace each run by its length and digit. */
function describe(term: string): string {
    let out = "";
    let index = 0;
    while (index < term.length) {
        const digit = term[index] ?? "";
        let length = 1;
        while (index + length < term.length && term[index + length] === digit) {
            length += 1;
        }
        out += `${length}${digit}`;
        index += length;
    }
    return out;
}

/**
 * The Look-and-Say generator.
 *
 * @param input `{ terms }` - how many terms to produce.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const target =
        typeof task.terms === "number" && Number.isFinite(task.terms)
            ? Math.max(1, Math.min(10, Math.trunc(task.terms)))
            : 6;

    let term = "1";
    const produced: string[] = [term];
    let step = 0;

    // Frame 0: the seed term.
    yield {
        stepNumber: step,
        entities: rows(term, ""),
        edges: [],
        description: `Look-and-say starts at "1"; aiming for ${target} term(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { terms: [...produced], index: 1, target },
    };
    step += 1;

    for (let index = 1; index < target; index += 1) {
        // Loop condition: another term is still needed.
        yield {
            stepNumber: step,
            entities: rows(term, ""),
            edges: [],
            description: `Term ${index} of ${target}: describing "${term}".`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { terms: [...produced], index, target },
        };
        step += 1;

        let next = "";
        let cursor = 0;
        while (cursor < term.length) {
            const digit = term[cursor] ?? "";
            let length = 1;
            while (cursor + length < term.length && term[cursor + length] === digit) {
                length += 1;
            }

            // Reading the run that starts at cursor.
            yield {
                stepNumber: step,
                entities: rows(term, next, cursor),
                edges: [],
                description: `Read a run of ${length} copy(ies) of '${digit}' at position ${cursor}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { terms: [...produced], index, runDigit: digit, runLength: length },
            };
            step += 1;

            next += `${length}${digit}`;

            // Emitting the run description.
            yield {
                stepNumber: step,
                entities: rows(term, next, cursor),
                edges: [],
                description: `Emit "${length}${digit}" so the new term reads "${next}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { terms: [...produced], index, next },
            };
            step += 1;

            cursor += length;
        }

        term = next;
        produced.push(term);

        // The new term is complete.
        yield {
            stepNumber: step,
            entities: rows(term, ""),
            edges: [],
            description: `Term ${index + 1} is "${term}" (length ${term.length}).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { terms: [...produced], index: index + 1, target },
        };
        step += 1;

        // Repeat with the new term unless this was the last one.
        yield {
            stepNumber: step,
            entities: rows(term, ""),
            edges: [],
            description: index + 1 < target ? `Repeat with "${term}".` : `Reached ${target} term(s).`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { terms: [...produced], index: index + 1, target },
        };
        step += 1;
    }

    // Final summary.
    yield {
        stepNumber: step,
        entities: rows(term, "").map((entity) => ({ ...entity, state: "sorted" as EntityState })),
        edges: [],
        description: `Done: ${target} term(s), the last being "${term}".`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { terms: [...produced], index: produced.length, target, lastLength: term.length },
    };
}

/** The Look-and-Say module, registered with the engine. */
const module: AlgorithmModule = {
    id: "look-and-say-sequence",
    name: "Look-and-Say Sequence",
    category: "math",
    complexity: { time: "O(L) per term", space: "O(L)" },
    defaultInput: { terms: 6 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with term ← \"1\" and count ← 1",
        "while count < target:",
        "scan the term for the next run of equal digits",
        "emit the run length followed by its digit",
        "term ← the emitted description; count ← count + 1",
        "repeat with the new term",
        "done: return the last term",
    ],
    education: {
        intuition:
            "Each term is a spoken description of the one before it. Reading a run of digits and writing down how many there are and which digit it was turns a string into a longer, self-referential string. The rule is trivial but the growth rate is a famous constant.",
        invariants: [
            "Every term is exactly the description of the previous term.",
            "Runs are maximal, so no two adjacent emitted pairs share the same digit.",
            "After the first term only the digits 1, 2 and 3 appear.",
        ],
        correctness:
                "The scan advances by whole runs, and each run is emitted once as its length and digit, which is precisely the definition of the next term. Because the cursor always moves forward by the run length, the scan terminates and covers every digit exactly once.",
        complexityRationale:
            "Describing one term touches each digit once, so a pass costs linear time in the term length and the assembled string uses linear space. The length grows geometrically, so the cost is dominated by the last term.",
        uses: [
            "Illustrating run-length encoding and string growth",
            "Recreational mathematics and sequence puzzles",
            "Studying the Conway constant and element decay",
        ],
        references: [
            "Conway, The Weird and Wonderful Chemistry of Audioactive Decay, Eureka, 1986",
            "Sloane, OEIS A005150, the look-and-say sequence",
        ],
        workedExample:
            "Starting from \"1\": the run is one 1, giving \"11\". Then \"11\" is two 1s, giving \"21\". Then \"21\" is one 2 and one 1, giving \"1211\". Then \"1211\" is one 1, one 2 and two 1s, giving \"111221\".",
    },
};

export default module;
