/**
 * roman-numeral-conversion.ts – Greedy integer to Roman numeral conversion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Converts an integer between 1 and 3999 into a Roman numeral. It walks a
 * table of denominations from largest to smallest, including the subtractive
 * pairs (900 = CM, 400 = CD, 90 = XC, 40 = XL, 9 = IX, 4 = IV), and repeatedly
 * appends a symbol while subtracting its value from the remainder.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(number of symbols emitted) – at most a few per denomination
 *   Space: O(number of symbols) for the result
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The symbol just appended is YELLOW (comparing).
 *   - Symbols already appended are GREEN (sorted).
 *   - While the numeral is still empty the remaining number is shown instead.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Denomination table, largest first, including subtractive pairs. */
const DENOMINATIONS: Array<[number, string]> = [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
];

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/** State map that marks every character up to `last` as settled. */
function settled(numeral: string, last = numeral.length - 1): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < numeral.length; i += 1) states.set(i, i === last ? "comparing" : "sorted");
    return states;
}

/**
 * The Roman numeral generator.
 *
 * @param input `{ value }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { value?: number } | null) ?? {};
    const requested = typeof task.value === "number" ? Math.trunc(task.value) : 1994;
    const value = requested >= 1 && requested <= 3999 ? requested : 1994;

    let remainder = value;
    let numeral = "";
    let step = 0;

    // Frame 0: the decimal input.
    yield {
        stepNumber: step,
        entities: makeText(String(value)),
        edges: [],
        description: `Convert ${value} to a Roman numeral.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { value, numeral },
    };
    step += 1;

    for (const [denomination, symbol] of DENOMINATIONS) {
        if (remainder === 0) break;

        // Consider this denomination.
        yield {
            stepNumber: step,
            entities: makeText(numeral.length > 0 ? numeral : String(remainder), settled(numeral)),
            edges: [],
            description: `Consider ${denomination} (${symbol}); remainder is ${remainder}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { denomination, symbol, remainder, numeral },
        };
        step += 1;

        while (remainder >= denomination) {
            // Check before subtracting.
            yield {
                stepNumber: step,
                entities: makeText(
                    numeral.length > 0 ? numeral : String(remainder),
                    settled(numeral),
                ),
                edges: [],
                description: `${remainder} >= ${denomination}, so ${symbol} fits.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { denomination, symbol, remainder, numeral },
            };
            step += 1;

            remainder -= denomination;
            numeral += symbol;

            yield {
                stepNumber: step,
                entities: makeText(numeral, settled(numeral)),
                edges: [],
                description: `Append ${symbol}; remainder is now ${remainder}.`,
                codeLineNumber: 3,
                layout: "text",
                meta: { denomination, symbol, remainder, numeral },
            };
            step += 1;
        }
    }

    // Final frame.
    yield {
        stepNumber: step,
        entities: makeText(numeral, new Map(numeral.split("").map((_, i) => [i, "sorted"]))),
        edges: [],
        description: `${value} in Roman numerals is ${numeral}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: { value, numeral, length: numeral.length },
    };
}

/** The Roman numeral module, registered with the engine. */
const module: AlgorithmModule = {
    id: "roman-numeral-conversion",
    name: "Roman Numeral Conversion",
    category: "string",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { value: 1994 },
    visualType: "text",
    run,
    pseudocode: [
        "start with the number and an empty numeral",
        "for each denomination from largest to smallest",
        "while the remainder is at least the denomination",
        "append its symbol and subtract it from the remainder",
        "stop when the remainder is zero and return the numeral",
    ],
    education: {
        intuition:
            "Roman numerals are written greedily: take the largest value that still fits, write its symbol, and repeat on what is left. Including the subtractive pairs such as 4 = IV and 900 = CM keeps the representation canonical and short.",
        invariants: [
            "The numeral built so far plus the remaining value always equals the original number.",
            "Denominations are considered in strictly decreasing order, so no symbol is ever written before a larger one that still fit.",
            "The remainder is never negative.",
        ],
        correctness:
            "Each subtraction reduces the remainder by exactly the value of the appended symbols, so the invariant holds inductively. When the loop ends the remainder is zero and the numeral equals the input. Because denominations are processed largest first, the output uses each symbol as often as the standard form allows, which yields the canonical numeral for values from 1 to 3999.",
        complexityRationale:
            "Each iteration appends at least one symbol and there are at most a constant number of symbols per denomination, so the work is proportional to the length of the result, which is at most fifteen characters.",
        uses: [
            "Formatting chapter numbers and clock faces",
            "Parsing historical and legal documents",
            "Teaching greedy algorithms on a familiar problem",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Volume 1, Section 1.2.2",
            "Standard subtractive notation as described by the Encyclopaedia Britannica entry on Roman numerals",
        ],
        workedExample:
            'For 1994 the table takes 1000 (M), then 900 (CM), then 90 (XC), then 4 (IV), leaving 0 and producing "MCMXCIV".',
    },
};

export default module;
