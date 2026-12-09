/**
 * order-preserving-matching.ts - Order-preserving pattern matching.
 *
 * Two strings of equal length are order-isomorphic when they induce the same
 * ordering: for every pair of positions, the first string has a smaller,
 * equal, or larger comparison exactly when the second does. The actual
 * characters are irrelevant. Encoding each string by its dense rank (equal
 * characters share a rank, and ranks follow value order) turns the test into
 * plain array equality, so a sliding window can be compared rank by rank.
 *
 *   Time:  O((n - m + 1) * m log m) for the naive window ranking
 *   Space: O(m)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build one character entity per text character with per-index states.
 *
 * @param text The text to display.
 * @param states Optional index to state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * Dense rank encoding: equal values get equal ranks, and ranks preserve order.
 *
 * @param values The sequence to encode.
 * @returns One rank per position.
 */
function denseRanks(values: number[]): number[] {
    const distinct = [...new Set(values)].sort((a, b) => a - b);
    return values.map((value) => distinct.indexOf(value));
}

/**
 * The order-preserving matching generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = task.text ?? "3152675";
    const pattern = task.pattern ?? "ABC";

    const n = text.length;
    const m = pattern.length;
    const patternRanks = denseRanks(pattern.split("").map((char) => char.charCodeAt(0)));
    const matches: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Pattern "${pattern}" has rank encoding [${patternRanks.join(", ")}].`,
        codeLineNumber: 0,
        layout: "text",
        meta: { patternRanks, matches: [...matches] },
    };
    step += 1;

    if (m === 0 || m > n) {
        yield {
            stepNumber: step,
            entities: makeText(text),
            edges: [],
            description:
                m === 0
                    ? "The pattern is empty, so there is nothing to match."
                    : "The pattern is longer than the text.",
            codeLineNumber: 5,
            layout: "text",
            meta: { patternRanks, matches: [] },
        };
        return;
    }

    for (let i = 0; i + m <= n; i += 1) {
        const windowStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) windowStates.set(i + j, "comparing");
        yield {
            stepNumber: step,
            entities: makeText(text, windowStates),
            edges: [],
            description: `Sliding the window to position ${i}: "${text.slice(i, i + m)}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { window: i, patternRanks, matches: [...matches] },
        };
        step += 1;

        const window = text
            .slice(i, i + m)
            .split("")
            .map((char) => char.charCodeAt(0));
        const windowRanks = denseRanks(window);
        yield {
            stepNumber: step,
            entities: makeText(text, windowStates),
            edges: [],
            description: `Window ranks [${windowRanks.join(", ")}].`,
            codeLineNumber: 2,
            layout: "text",
            meta: { window: i, patternRanks, windowRanks, matches: [...matches] },
        };
        step += 1;

        let agree = true;
        let firstDisagreement = -1;
        for (let j = 0; j < m; j += 1) {
            if (patternRanks[j] !== windowRanks[j]) {
                agree = false;
                firstDisagreement = j;
                break;
            }
        }

        const compareStates = new Map<number, EntityState>();
        for (let j = 0; j < m; j += 1) {
            if (!agree && j === firstDisagreement) compareStates.set(i + j, "error");
            else if (!agree && j < firstDisagreement) compareStates.set(i + j, "sorted");
            else compareStates.set(i + j, agree ? "sorted" : "visited");
        }
        yield {
            stepNumber: step,
            entities: makeText(text, compareStates),
            edges: [],
            description: agree
                ? `All ${m} ranks agree at ${i}.`
                : `Rank ${firstDisagreement} disagrees: pattern ${patternRanks[firstDisagreement]} versus window ${windowRanks[firstDisagreement]}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { window: i, patternRanks, windowRanks, matches: [...matches] },
        };
        step += 1;

        if (agree) {
            matches.push(i);
            const hitStates = new Map<number, EntityState>();
            for (let j = 0; j < m; j += 1) hitStates.set(i + j, "sorted");
            yield {
                stepNumber: step,
                entities: makeText(text, hitStates),
                edges: [],
                description: `Window ${i} is order-isomorphic to "${pattern}".`,
                codeLineNumber: 4,
                layout: "text",
                meta: { window: i, patternRanks, windowRanks, matches: [...matches] },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const start of matches) {
        for (let j = 0; j < m; j += 1) finalStates.set(start + j, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeText(text, finalStates),
        edges: [],
        description:
            matches.length === 0
                ? "No order-preserving occurrence."
                : `Order-preserving occurrences at ${matches.join(", ")}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { patternRanks, matches },
    };
}

/** The order-preserving matching module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sometimes only the shape of the data matters: a pattern like low, middle, high should match any window that rises, no matter the actual values. Assigning dense ranks replaces each value by its position among the distinct values, so two sequences match exactly when their rank arrays match. The pattern is ranked once, then every window is ranked and compared.",
        invariants: [
            "Equal values receive equal ranks, and smaller values receive smaller ranks.",
            "Two sequences are order-isomorphic exactly when their dense rank arrays are equal.",
            "The pattern ranks never change during the scan.",
            "A window is recorded only after every rank position agrees.",
        ],
        correctness:
            "Dense ranking is an order embedding: a < b iff rank(a) < rank(b), and a = b iff rank(a) = rank(b). Therefore equality of rank arrays is equivalent to equality of all pairwise comparisons, which is the definition of order isomorphism. The scan tests every window exactly once, so the reported list is exactly the set of order-preserving occurrences.",
        complexityRationale:
            "Each of the n - m + 1 windows is ranked in O(m log m) with a sort of its distinct values and compared in O(m), giving O((n - m + 1) * m log m) time. Only the rank arrays for one window are stored, so space is O(m).",
        uses: [
            "Time-series motif discovery, where shape matters more than scale",
            "Stock and sensor pattern search",
            "Music and melody matching independent of key",
        ],
        references: [
            "Kubica et al., A Linear Time Algorithm for Consecutive Ones Property with Applications to Order-Preserving Pattern Matching, 2013",
            "Kim et al., Order-Preserving Matching, Theoretical Computer Science 525 (2014)",
        ],
        workedExample:
            'Pattern "ABC" ranks as [0, 1, 2], the increasing shape. In text "3152675" the window "267" ranks [0, 1, 2] and matches, while "315" ranks [1, 0, 2] and does not.',
    },
    id: "order-preserving-matching",
    name: "Order-Preserving Matching",
    category: "string",
    complexity: { time: "O(n * m log m)", space: "O(m)" },
    defaultInput: { text: "3152675", pattern: "ABC" },
    visualType: "text",
    run,
    pseudocode: [
        "compute the dense rank encoding of the pattern",
        "slide a window of the pattern's length over the text",
        "compute the dense rank encoding of the window",
        "compare the pattern ranks with the window ranks",
        "when every rank agrees, record the window as a match",
        "done: report every order-preserving match",
    ],
};

export default module;
