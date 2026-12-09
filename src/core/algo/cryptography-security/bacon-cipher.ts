/**
 * bacon-cipher.ts - Bacon's Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bacon's cipher hides a message in a sequence of two distinguishable symbols,
 * classically two typefaces printed as a and b. Each letter becomes a group of
 * five symbols, so the payload looks like innocuous text while the pattern
 * carries the secret. This version uses the historic 24-letter alphabet that
 * merges J with I and V with U, and it runs the decode phase as well so the
 * round trip is visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message letters
 *   Space: O(n) for the five-symbol groups
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per produced a/b symbol.
 *   - Encoding frames grow the symbol row; decoding frames regroup it.
 *   - The final frame reports both the symbols and the recovered text.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** The historic 24-letter Bacon alphabet: J folds into I and V into U. */
export const BACON_ALPHABET = "ABCDEFGHIKLMNOPQRSTUWXYZ";

/** Uppercase, fold J to I and V to U, and keep only Bacon letters. */
export function normalizeBacon(text: string): string {
    return [...text.toUpperCase()]
        .map((ch) => (ch === "J" ? "I" : ch === "V" ? "U" : ch))
        .filter((ch) => BACON_ALPHABET.includes(ch))
        .join("");
}

/** Five-symbol pattern for a Bacon letter index, most significant bit first. */
export function baconPattern(index: number): string {
    return index.toString(2).padStart(5, "0").replace(/0/g, "a").replace(/1/g, "b");
}

/** Encode text into a/b symbols; non-letters are dropped. */
export function baconEncode(text: string): string {
    const normalized = normalizeBacon(text);
    let bits = "";
    for (const ch of normalized) {
        const index = BACON_ALPHABET.indexOf(ch);
        if (index >= 0) bits += baconPattern(index);
    }
    return bits;
}

/** Decode a/b symbols in groups of five back into letters. */
export function baconDecode(bits: string): string {
    let out = "";
    for (let i = 0; i + 5 <= bits.length; i += 5) {
        const group = bits.slice(i, i + 5).replace(/[^ab]/g, "a");
        const index = parseInt(group.replace(/a/g, "0").replace(/b/g, "1"), 2);
        out += BACON_ALPHABET[index] ?? "";
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "JIVE";
    const normalized = normalizeBacon(text);
    const rawLetters = [...text.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z");
    let bits = "";
    let decoded = "";

    const entities = (active: number): VisualEntity[] =>
        [...bits].map((symbol, index) => ({
            id: `bit-${index}`,
            type: "character" as const,
            label: symbol,
            value: symbol,
            state: index === active ? "active" : index < active ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, group: Math.floor(index / 5) },
        }));

    let step = 0;
    const push = (codeLineNumber: number, description: string, active: number, meta: Record<string, string | number>): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(active),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(0, `Preparing the five-symbol Bacon codes for ${normalized.length} letter(s) of "${text}".`, -1, {
        bits,
        encoded: bits,
        decoded,
        normalized,
    });

    for (let i = 0; i < normalized.length; i += 1) {
        const raw = rawLetters[i] ?? normalized[i] ?? "A";
        const folded = normalized[i] ?? "A";
        const index = BACON_ALPHABET.indexOf(folded);
        const pattern = baconPattern(index);
        yield push(1, `Take message letter ${raw}.`, i, { bits, encoded: bits, decoded, normalized, letter: raw });
        yield push(2, `${raw} folds to ${folded}${raw === folded ? " (already canonical)" : ""} in the 24-letter alphabet.`, i, {
            bits,
            encoded: bits,
            decoded,
            normalized,
            letter: raw,
            folded,
        });
        yield push(3, `${folded} is index ${index}, whose five-bit pattern is ${pattern}.`, i, {
            bits,
            encoded: bits,
            decoded,
            normalized,
            letter: folded,
            pattern,
        });
        bits += pattern;
        yield push(4, `Append ${pattern}, giving ${bits.length} symbol(s) so far.`, bits.length - 1, {
            bits,
            encoded: bits,
            decoded,
            normalized,
            letter: folded,
            pattern,
        });
    }

    yield push(5, `Decoding: split ${bits.length} symbols into groups of five.`, -1, {
        bits,
        encoded: bits,
        decoded,
        normalized,
    });

    for (let i = 0; i + 5 <= bits.length; i += 5) {
        const group = bits.slice(i, i + 5);
        const index = parseInt(group.replace(/a/g, "0").replace(/b/g, "1"), 2);
        const letter = BACON_ALPHABET[index] ?? "";
        decoded += letter;
        yield push(6, `Group ${group} is ${index} in binary, which maps back to ${letter}.`, i + 4, {
            bits,
            encoded: bits,
            decoded,
            normalized,
            group,
            letter,
        });
    }

    yield push(7, `Done: "${text}" encodes to "${bits}" and decodes to "${decoded}".`, -1, {
        bits,
        encoded: bits,
        decoded,
        normalized,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Bacon's cipher turns each letter into a fixed-length pattern of two symbols. The secret is carried by the pattern rather than by the visible characters, which is why it doubles as steganography: choose two typefaces, or two kinds of punctuation, and the payload hides in plain sight. Five binary positions give thirty-two combinations, enough for a merged 24-letter alphabet.",
        invariants: [
            "Every encoded group has exactly five symbols.",
            "A letter's pattern is the five-bit binary representation of its index in the 24-letter alphabet.",
            "J and V never appear after normalization; they decode as I and U.",
        ],
        correctness:
            "The alphabet has twenty-four distinct letters, so their indices are unique and the five-bit patterns are unique as well. Encoding concatenates those patterns and decoding reads back fixed groups of five, converts the group to an index, and looks up the same alphabet. Therefore decode of encode returns exactly the normalized text, and no two normalized letters share a pattern.",
        complexityRationale:
            "Each letter expands to a constant five symbols and each group collapses in constant time, so both directions are linear in the number of letters. The symbol string is the only growing storage.",
        uses: [
            "Steganographic hiding of a message inside cover text",
            "Teaching binary encodings and fractionation",
            "Puzzle design where two symbol classes are available"
        ],
        references: [
            "Bacon, The Advancement of Learning, 1605",
            "Kahn, The Codebreakers, 1967",
            "Gardner, Codes, Ciphers and Secret Writing, 1972"
        ],
        workedExample:
            "The letter C is index two in the 24-letter alphabet, and two in five-bit binary is 00010, which is written aaaba. Decoding aaaba reads 00010 back as two, returning C. The letter J is first folded to I, and V is folded to U.",
    },
    id: "bacon-cipher",
    name: "Bacon's Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "JIVE" },
    visualType: "text",
    run,
    pseudocode: [
        "prepare the five-bit Bacon code for each letter",
        "for each letter of the message",
        "fold J into I and V into U",
        "look up the letter's five-symbol pattern",
        "append the pattern to the symbol stream",
        "to decode, split the symbols into groups of five",
        "map each group back to its letter",
        "done: return the symbols and the recovered text",
    ],
};

export default module;
