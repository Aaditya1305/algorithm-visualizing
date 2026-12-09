/**
 * thue-morse-sequence.ts – Thue-Morse word by iterated morphism
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Thue-Morse word is the fixed point of the morphism 0 -> 01, 1 -> 10.
 * Starting from "0" and applying the morphism r times yields a word of length
 * 2^r whose nth symbol is the parity of the number of 1 bits in n. The word is
 * famous for being overlap-free: it contains no block of the form axaxa.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^r) – every round doubles the word
 *   Space: O(2^r) for the word
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The freshly appended complement is PINK (highlight).
 *   - The copied prefix stays IDLE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The morphism is the simplest self-similar substitution.
 *   - The parity formula gives a direct, independent way to check the word.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The word to display.
 * @param states Optional index -> state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The Thue-Morse generator.
 *
 * @param input `{ rounds }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number } | null) ?? {};
    const requested = typeof task.rounds === "number" ? Math.trunc(task.rounds) : 4;
    const rounds = Math.min(6, Math.max(1, requested));

    let word = "0";
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(word),
        edges: [],
        description: `Start with the single symbol "${word}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { round: 0, length: word.length },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        const copy = word;
        yield {
            stepNumber: step,
            entities: makeText(copy),
            edges: [],
            description: `Round ${round + 1}: copy "${copy}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { round: round + 1, length: copy.length },
        };
        step += 1;

        const complement = copy
            .split("")
            .map((symbol) => (symbol === "0" ? "1" : "0"))
            .join("");
        word = copy + complement;

        const states = new Map<number, EntityState>();
        for (let index = copy.length; index < word.length; index += 1) {
            states.set(index, "highlight");
        }

        yield {
            stepNumber: step,
            entities: makeText(word, states),
            edges: [],
            description: `Append the complement "${complement}" to get "${word}".`,
            codeLineNumber: 2,
            layout: "text",
            meta: { round: round + 1, length: word.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeText(word),
            edges: [],
            description: `Round ${round + 1} complete: the word doubled to length ${word.length}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { round: round + 1, length: word.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeText(word),
        edges: [],
        description: `Done: the Thue-Morse word is "${word}".`,
        codeLineNumber: 4,
        layout: "text",
        meta: { round: rounds, length: word.length, word },
    };
}

/** The Thue-Morse module, registered with the engine. */
const module: AlgorithmModule = {
    id: "thue-morse-sequence",
    name: "Thue-Morse Sequence",
    category: "string",
    complexity: { time: "O(2^r)", space: "O(2^r)" },
    defaultInput: { rounds: 4 },
    visualType: "text",
    run,
    pseudocode: [
        "start with the single symbol 0",
        "copy the current word",
        "append the bitwise complement of the copy",
        "the word doubles in length each round",
        "done: return the Thue-Morse word",
    ],
    education: {
        intuition:
            "Repeatedly replace 0 by 01 and 1 by 10. Each round appends the flipped copy of the word, so the result is self-similar and gets twice as long.",
        invariants: [
            "After r rounds the word has exactly 2^r symbols.",
            "The symbol at position n is the parity of the 1 bits in the binary form of n.",
            "No two adjacent rounds ever introduce an overlap of the form axaxa.",
        ],
        correctness:
            "The parity formula holds initially for n = 0 and, when a round appends the complement, every new position n + 2^r gets the opposite parity of n, matching the flipped copy. Induction on r proves the morphism and the parity formula describe the same word. Overlap-freeness follows from the absence of 000, 111 and 01010 blocks after any number of rounds.",
        complexityRationale:
            "Each round copies and flips the whole word, so round r costs O(2^r) time and the final word occupies O(2^r) space. The total over all rounds is dominated by the last one.",
        uses: [
            "Combinatorics on words and overlap-free sequences",
            "Construction of the Prouhet-Tarry-Escott partition",
            "Test sequences for compression and indexing code",
        ],
        references: [
            "Morse, Recurrent Geodesics in a Symmetric Space of Negative Curvature, 1921",
            "Allouche and Shallit, Automatic Sequences: Theory, Applications, Generalizations, 2003",
        ],
        workedExample:
            'Four rounds give 0 -> 01 -> 0110 -> 01101001 -> 0110100101101001. At index 6 the binary form is 110, which has two 1 bits, so the symbol is 0, matching the fourth round word.',
    },
};

export default module;
