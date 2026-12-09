/**
 * porta-cipher.ts - Porta Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Porta cipher is a reciprocal polyalphabetic substitution from the
 * sixteenth century. Each key letter selects one of thirteen rows; a row is a
 * pairing of the first thirteen letters A-M with a rotated copy of the second
 * half N-Z. Because every row is an involution, the same routine both encrypts
 * and decrypts. Non-letters pass through untouched and do not advance the key.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message characters
 *   Space: O(n) for the output and the character display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per message symbol.
 *   - The current symbol is highlighted while its row and partner are chosen.
 *   - The final frame shows the complete transformed message.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_KEY = "PORTA";

/**
 * Map a zero-based letter index through one reciprocal Porta row.
 * Rows 0..12 pair A-M with a rotated N-Z half, so the map is its own inverse.
 */
export function portaMap(index: number, row: number): number {
    if (index < 13) return 13 + ((index + row) % 13);
    const mirrored = index - 13;
    return ((mirrored - row) % 13 + 13) % 13;
}

/** Encrypt or decrypt a message; Porta is reciprocal, so one routine does both. */
export function portaCipher(text: string, key: string): string {
    const keyLetters = [...key.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z");
    const effectiveKey = keyLetters.length > 0 ? keyLetters : [...DEFAULT_KEY];
    let keyIndex = 0;
    let out = "";
    for (const ch of text) {
        const upper = ch.toUpperCase();
        const code = upper.charCodeAt(0) - 65;
        if (code < 0 || code > 25) {
            out += ch;
            continue;
        }
        const keyCode = (effectiveKey[keyIndex % effectiveKey.length] ?? "A").charCodeAt(0) - 65;
        keyIndex += 1;
        const mapped = portaMap(code, keyCode >> 1);
        const letter = String.fromCharCode(65 + mapped);
        out += ch === upper ? letter : letter.toLowerCase();
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; key?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "PORTA CIPHER";
    const key = typeof task.key === "string" && /[A-Za-z]/.test(task.key) ? task.key : DEFAULT_KEY;
    const chars = [...text];
    const output: string[] = [];

    const entities = (active: number): VisualEntity[] =>
        chars.map((ch, index) => ({
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: index === active ? "active" : index < active ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, output: output[index] ?? ch },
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

    yield push(0, `Building the thirteen reciprocal Porta rows for the key "${key}".`, -1, {
        output: "",
        length: chars.length,
        key,
        keyIndex: 0,
    });

    const keyLetters = [...key.toUpperCase()].filter((ch) => ch >= "A" && ch <= "Z");
    yield push(1, `Key stream repeats ${keyLetters.join("") || DEFAULT_KEY}; each letter is used only on message letters.`, -1, {
        output: "",
        length: chars.length,
        key,
        keyIndex: 0,
    });

    let keyIndex = 0;
    for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i] ?? "";
        const upper = ch.toUpperCase();
        const code = upper.charCodeAt(0) - 65;
        if (code < 0 || code > 25) {
            output.push(ch);
            yield push(5, `"${ch}" is not a letter, so it is copied unchanged and the key does not advance.`, i, {
                output: output.join(""),
                index: i,
                input: ch,
                mapped: ch,
                keyIndex,
            });
            continue;
        }
        const keyLetter = (keyLetters[keyIndex % keyLetters.length] ?? "A");
        const row = (keyLetter.charCodeAt(0) - 65) >> 1;
        yield push(2, `Key letter ${keyLetter} selects row ${row} of the thirteen rows.`, i, {
            output: output.join(""),
            index: i,
            input: ch,
            keyLetter,
            row,
            keyIndex,
        });
        const mapped = portaMap(code, row);
        const letter = String.fromCharCode(65 + mapped);
        const outChar = ch === upper ? letter : letter.toLowerCase();
        output.push(outChar);
        yield push(code < 13 ? 3 : 4, code < 13
            ? `${ch} is in A-M, so it pairs with ${letter} in the shifted N-Z half.`
            : `${ch} is in N-Z, so it pairs back with ${letter} in the A-M half.`, i, {
            output: output.join(""),
            index: i,
            input: ch,
            mapped: outChar,
            row,
            keyIndex,
        });
        keyIndex += 1;
    }

    yield push(6, `Porta transformation complete: "${output.join("")}".`, -1, {
        output: output.join(""),
        length: chars.length,
        key,
        keyIndex,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Porta cipher writes the alphabet in two halves. For each key letter it shifts the lower half and pairs every upper-half letter with the lower-half letter opposite it. The pairing is symmetric, so a letter and its partner swap places: the same tableau turns ciphertext back into plaintext.",
        invariants: [
            "Every row is an involution: applying the same row twice returns the original letter.",
            "The key advances only on message letters, so punctuation never desynchronizes the stream.",
            "Row k pairs A-M with a rotation of N-Z by k positions.",
        ],
        correctness:
            "For a letter index i below thirteen the cipher returns thirteen plus (i + k) mod thirteen. The inverse computation for a lower-half letter j is (j - k) mod thirteen, which is exactly the upper-half index that produced j. Hence each row is a bijection equal to its own inverse, and applying the cipher twice with the same key restores every letter while leaving non-letters untouched.",
        complexityRationale:
            "Each character performs constant arithmetic and the key index advances at most once, so the work is proportional to the message length. The output string and the per-character visualization both grow linearly.",
        uses: [
            "Teaching reciprocal substitution and polyalphabetic keys",
            "Historical cryptanalysis exercises",
            "Puzzle and escape-room encoding"
        ],
        references: [
            "Kahn, The Codebreakers, 1967",
            "Pierce, Porta's cipher in The Sixteenth-Century Italian Cipher"
        ],
        workedExample:
            "With key PORTA the first key letter P has index fifteen, so row seven is used. The letter A (index zero) maps to thirteen plus seven, which is T. Applying row seven to T returns A, so the transformation reverses itself.",
    },
    id: "porta-cipher",
    name: "Porta Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "PORTA CIPHER", key: "PORTA" },
    visualType: "text",
    run,
    pseudocode: [
        "build the thirteen reciprocal Porta rows",
        "for each message letter, advance to the next key letter",
        "row = key letter index divided by two",
        "if the letter is A-M, output the shifted N-Z partner",
        "if the letter is N-Z, output the shifted A-M partner",
        "append the mapped letter, or copy a non-letter unchanged",
        "done: the output is the Porta ciphertext",
    ],
};

export default module;
