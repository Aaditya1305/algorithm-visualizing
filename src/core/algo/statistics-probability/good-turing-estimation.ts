/**
 * good-turing-estimation.ts - Good-Turing Frequency Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Good-Turing reallocates probability mass from words you have seen to words
 * you have not. It groups the vocabulary by how often each word occurred:
 * N[r] is the number of distinct words seen exactly r times. A word seen r
 * times gets the adjusted count
 *
 *     r* = (r + 1) * N[r + 1] / N[r]
 *
 * and the total mass reserved for unseen words is estimated as N[1] / N, where
 * N is the number of tokens. The intuition is that the count of words at r + 1
 * tells you how much of the r-level mass should really belong one level up. For
 * the largest observed r there is no N[r + 1], so the adjusted count is left at
 * r; this boundary rule is the usual pragmatic choice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + V) for n tokens and V distinct words
 *   Space: O(V) for the counts and the frequency-of-frequencies table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A table with one column per distinct count r and rows for r, N[r], r*.
 *   - The r* row fills in one column at a time.
 *   - The final frames report the unseen mass and per-word probabilities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface GoodTuringResult {
    /** Raw occurrence count per word. */
    counts: Record<string, number>;
    /** frequencies[r] = N[r], the number of words seen exactly r times. */
    frequencies: number[];
    /** adjusted[r] = r*, the Good-Turing adjusted count (0 when N[r] is 0). */
    adjusted: number[];
    /** Estimated probability mass of unseen words, N[1] / N. */
    unseenMass: number;
    /** Raw Good-Turing probability r* / N per word. */
    probabilities: Record<string, number>;
    /** Probabilities renormalized so seen words share 1 - unseenMass. */
    renormalized: Record<string, number>;
    /** Total number of tokens. */
    total: number;
}

/** Tally counts, build the frequency table, and apply Good-Turing. */
export function goodTuring(tokens: string[]): GoodTuringResult {
    const counts: Record<string, number> = {};
    for (const token of tokens) {
        counts[token] = (counts[token] ?? 0) + 1;
    }
    const total = tokens.length;
    const distinct = Object.values(counts);
    const maxCount = distinct.reduce((m, c) => Math.max(m, c), 0);
    const frequencies = new Array(maxCount + 1).fill(0);
    for (const c of distinct) {
        frequencies[c] += 1;
    }
    const adjusted = new Array(maxCount + 1).fill(0);
    for (let r = 1; r <= maxCount; r += 1) {
        if (frequencies[r] === 0) continue;
        const next = r + 1 <= maxCount ? frequencies[r + 1] : 0;
        adjusted[r] = next > 0 ? ((r + 1) * next) / frequencies[r] : r;
    }
    const unseenMass = total > 0 ? frequencies[1] / total : 0;
    const probabilities: Record<string, number> = {};
    const renormalized: Record<string, number> = {};
    let seenMass = 0;
    for (const [word, c] of Object.entries(counts)) {
        const p = total > 0 ? adjusted[c] / total : 0;
        probabilities[word] = p;
        seenMass += p;
    }
    const scale = seenMass > 0 ? (1 - unseenMass) / seenMass : 0;
    for (const [word, p] of Object.entries(probabilities)) {
        renormalized[word] = p * scale;
    }
    return { counts, frequencies, adjusted, unseenMass, probabilities, renormalized, total };
}

/** Build the r / N[r] / r* table, revealing adjusted counts up to a column. */
function makeCells(
    rs: number[],
    frequencies: number[],
    adjusted: number[],
    revealed: number,
    done: boolean,
): VisualEntity[] {
    const rows = ["r", "N[r]", "r*"];
    const entities: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < rs.length; col += 1) {
            const r = rs[col] as number;
            const shown = row < 2 || col < revealed || done;
            let state: EntityState = "idle";
            if (shown) {
                state = col === revealed - 1 && row === 2 && !done ? "comparing" : "sorted";
            }
            const value = row === 0 ? r : row === 1 ? (frequencies[r] ?? 0) : (adjusted[r] ?? 0);
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: shown ? `${rows[row]} ${value}` : `${rows[row]} ?`,
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, r },
            });
        }
    }
    return entities;
}

/** The Good-Turing generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tokens?: string[] } | null) ?? {};
    const tokens = Array.isArray(task.tokens) && task.tokens.length > 0
        ? task.tokens.filter((t): t is string => typeof t === "string")
        : ["the", "cat", "sat", "on", "the", "mat", "the", "cat", "and", "a", "dog", "sat", "on", "a", "log"];

    const result = goodTuring(tokens);
    const rs: number[] = [];
    for (let r = 1; r < result.frequencies.length; r += 1) {
        if ((result.frequencies[r] ?? 0) > 0) rs.push(r);
    }
    const metaBase = { total: result.total, distinct: Object.keys(result.counts).length, unseenMass: 0 };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(rs, result.frequencies, result.adjusted, 0, false),
        edges: [],
        description: `Read ${tokens.length} tokens over ${Object.keys(result.counts).length} distinct words.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase, tokenCount: tokens.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rs, result.frequencies, result.adjusted, 0, false),
        edges: [],
        description: `Frequency of frequencies: ${rs.map((r) => `N[${r}]=${result.frequencies[r]}`).join(", ")}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase, tokenCount: tokens.length },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rs, result.frequencies, result.adjusted, 0, false),
        edges: [],
        description: `Unseen mass N[1] / N = ${result.frequencies[1] ?? 0} / ${result.total} = ${result.unseenMass.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...metaBase, unseenMass: result.unseenMass, tokenCount: tokens.length },
    };
    step += 1;

    for (let i = 0; i < rs.length; i += 1) {
        const r = rs[i] as number;
        yield {
            stepNumber: step,
            entities: makeCells(rs, result.frequencies, result.adjusted, i + 1, false),
            edges: [],
            description: r + 1 < result.frequencies.length && (result.frequencies[r + 1] ?? 0) > 0
                ? `r = ${r}: r* = ${r + 1} * N[${r + 1}] / N[${r}] = ${(result.adjusted[r] as number).toFixed(4)}.`
                : `r = ${r}: no N[${r + 1}], keep r* = r = ${r}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { ...metaBase, unseenMass: result.unseenMass, currentR: r, tokenCount: tokens.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(rs, result.frequencies, result.adjusted, rs.length, false),
        edges: [],
        description: `Raw probability of a word seen r times is r* / N; renormalized so seen words share ${(1 - result.unseenMass).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            ...metaBase,
            unseenMass: result.unseenMass,
            probabilities: result.probabilities,
            renormalized: result.renormalized,
            tokenCount: tokens.length,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rs, result.frequencies, result.adjusted, rs.length, true),
        edges: [],
        description: `Done: adjusted counts ${rs.map((r) => `${r}->${(result.adjusted[r] as number).toFixed(3)}`).join(", ")}; unseen mass ${result.unseenMass.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...metaBase, unseenMass: result.unseenMass, tokenCount: tokens.length },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A word you have seen once might easily have been a word you have not seen at all, so its true frequency is probably a bit higher than one. Good-Turing makes that idea precise by comparing how many words sit at each count: if many words occur once and many occur twice, the once-seen words are probably undercounted by roughly the ratio of the two groups. The leftover mass is handed to the unseen vocabulary, which is exactly what a language model needs to avoid assigning zero probability to a new word.",
        invariants: [
            "The frequency table satisfies sum over r of r * N[r] = N, the total token count.",
            "The unseen mass N[1] / N is between zero and one.",
            "For each r below the maximum, N[r] * r* = (r + 1) * N[r + 1].",
        ],
        correctness:
            "The adjusted count is derived by asking how much mass is attached to words at level r and reassigning the part that belongs to level r + 1. Telescoping N[r] r* = (r + 1) N[r + 1] over r shows that all the mass of once-or-more-seen words except N[1] is retained, and N[1] is precisely the mass given to unseen words. The boundary rule for the maximum count keeps the last level from being assigned zero. Raw probabilities need not sum to one because of that boundary, so a renormalization step distributes the seen mass to match 1 minus the unseen mass.",
        complexityRationale:
            "Tallying tokens is one pass over the input, building the frequency table is one pass over the distinct words, and the per-word probabilities are one more pass. All are linear, and only arrays of size V and max count are stored.",
        uses: [
            "Smoothing n-gram language models",
            "Estimating species richness from capture counts",
            "Assigning probability to rare or unseen events in text corpora",
        ],
        references: [
            "I. J. Good, The Population Frequencies of Species and the Estimation of Population Parameters, Biometrika, 1953",
            "W. A. Gale and I. J. Good, Good-Turing Frequency Estimation Without Tears, Journal of Quantitative Linguistics, 1995",
        ],
        workedExample:
            "For a corpus with four words seen once, four seen twice, and one seen three times, N[1] = 4 and N = 15, so the unseen mass is 4/15. A once-seen word gets r* = 2 * 4 / 4 = 2, a twice-seen word gets 3 * 1 / 4 = 0.75, and the three-time word keeps r* = 3.",
    },
    id: "good-turing-estimation",
    name: "Good-Turing Estimation",
    category: "statistics-probability",
    complexity: { time: "O(n + V)", space: "O(V)" },
    defaultInput: {
        tokens: ["the", "cat", "sat", "on", "the", "mat", "the", "cat", "and", "a", "dog", "sat", "on", "a", "log"],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the token sequence and tally the count c of each word",
        "build N[r], the number of words that occur exactly r times",
        "estimate the probability mass of unseen words as N[1] / N",
        "for each r with N[r] > 0 set the adjusted count r* = (r + 1) N[r + 1] / N[r]",
        "assign each word of count r the raw probability r* / N",
        "done: report adjusted counts and the unseen mass",
    ],
};

export default module;
