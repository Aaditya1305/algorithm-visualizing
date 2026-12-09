/**
 * base64-encoding.ts – Base64 encoding of UTF-8 text
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Base64 packs binary data into printable ASCII. The text is first encoded as
 * UTF-8 bytes, then every three bytes (24 bits) are split into four 6-bit
 * values, each mapped to a character of the 64-symbol alphabet. A trailing
 * group of one or two bytes is padded with zeros and the output is filled with
 * '=' so the result length is always a multiple of four.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each byte is touched a constant number of times
 *   Space: O(n) for the byte array and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bytes of the current group are YELLOW (comparing).
 *   - Bytes already encoded are GREEN (sorted).
 *   - The final frame shows the encoded characters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** The standard Base64 alphabet. */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Encode a string as UTF-8 bytes by hand, so the module needs no platform API.
 *
 * @param text The string.
 * @returns UTF-8 byte values.
 */
function utf8Bytes(text: string): number[] {
    const bytes: number[] = [];
    for (const ch of text) {
        const code = ch.codePointAt(0) ?? 0;
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code < 0x10000) {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        } else {
            bytes.push(
                0xf0 | (code >> 18),
                0x80 | ((code >> 12) & 0x3f),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f),
            );
        }
    }
    return bytes;
}

/** One character entity per byte, labeled in hexadecimal. */
function byteEntities(bytes: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return bytes.map((byte, index) => ({
        id: `byte-${index}`,
        type: "character" as const,
        label: byte.toString(16).padStart(2, "0"),
        value: byte,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Base64 generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello";
    const bytes = utf8Bytes(text);

    let step = 0;
    let output = "";

    // Frame 0: the UTF-8 bytes.
    yield {
        stepNumber: step,
        entities: byteEntities(bytes),
        edges: [],
        description: `"${text}" is ${bytes.length} UTF-8 byte${bytes.length === 1 ? "" : "s"}.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { text, byteCount: bytes.length },
    };
    step += 1;

    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i] ?? 0;
        const b1 = bytes[i + 1];
        const b2 = bytes[i + 2];

        const groupStates = new Map<number, EntityState>();
        for (let k = 0; k < i; k += 1) groupStates.set(k, "sorted");
        groupStates.set(i, "comparing");
        if (b1 !== undefined) groupStates.set(i + 1, "comparing");
        if (b2 !== undefined) groupStates.set(i + 2, "comparing");

        // Take the next group of up to three bytes.
        yield {
            stepNumber: step,
            entities: byteEntities(bytes, groupStates),
            edges: [],
            description: `Take byte group starting at ${i}: ${[b0, b1, b2]
                .filter((v) => v !== undefined)
                .map((v) => (v as number).toString(16).padStart(2, "0"))
                .join(" ")}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { groupStart: i, output },
        };
        step += 1;

        // Pack the 24-bit word and split it into four 6-bit values.
        const triple = (b0 << 16) | ((b1 ?? 0) << 8) | (b2 ?? 0);
        const sextets = [
            (triple >> 18) & 0x3f,
            (triple >> 12) & 0x3f,
            (triple >> 6) & 0x3f,
            triple & 0x3f,
        ];
        const used = b1 === undefined ? 1 : b2 === undefined ? 2 : 3;

        yield {
            stepNumber: step,
            entities: byteEntities(bytes, groupStates),
            edges: [],
            description: `24-bit word ${triple.toString(2).padStart(24, "0")} splits into ${sextets
                .map((v) => v.toString().padStart(2))
                .join(" ")}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { sextets, output },
        };
        step += 1;

        // Map each 6-bit value to an alphabet character, padding the tail.
        for (let k = 0; k < 4; k += 1) {
            const filled = k < used + 1;
            const char = filled ? ALPHABET[sextets[k] ?? 0] ?? "" : "=";
            output += char;

            yield {
                stepNumber: step,
                entities: byteEntities(bytes, groupStates),
                edges: [],
                description: `Sextet ${sextets[k]} maps to '${char}'; output is now ${output}.`,
                codeLineNumber: filled ? 3 : 4,
                layout: "text",
                meta: { sextet: sextets[k], char, output },
            };
            step += 1;
        }
    }

    // Final frame: the encoded characters.
    yield {
        stepNumber: step,
        entities: makeCharacters(output, "base64"),
        edges: [],
        description: `Base64 of "${text}" is ${output.length === 0 ? "(empty)" : output}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { text, output, byteCount: bytes.length },
    };
}

/** The Base64 module, registered with the engine. */
const module: AlgorithmModule = {
    id: "base64-encoding",
    name: "Base64 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello" },
    visualType: "text",
    run,
    pseudocode: [
        "encode the text as UTF-8 bytes",
        "process the bytes three at a time",
        "split each 24-bit word into four 6-bit values",
        "map each value through the Base64 alphabet",
        "pad the final group with '=' when bytes are missing",
        "return the encoded string",
    ],
    education: {
        intuition:
            "Base64 exists so binary data can travel through channels that only accept printable text. Every three input bytes become exactly four output characters, each carrying six bits, and '=' marks the unused slots of an incomplete final group.",
        invariants: [
            "Concatenating the bits of the four output characters reproduces the 24-bit group.",
            "The output length is always a multiple of four.",
            "Padding appears only in the final group, and only when the input length is not a multiple of three.",
        ],
        correctness:
            "Splitting 24 bits into four disjoint 6-bit fields is exact, and the alphabet is a bijection between 6-bit values and characters, so each group is encoded reversibly. For a short final group the missing bytes are treated as zero and the corresponding characters are replaced by '=', which the decoder discards, so the original bytes are recovered exactly.",
        complexityRationale:
            "The UTF-8 pass touches each character once and the encoding pass touches each byte once, so both time and space are linear in the input size; the output is about four thirds of the byte count.",
        uses: [
            "Embedding binary data in JSON, XML, or email",
            "Data URLs for inline images and fonts",
            "Transporting keys and certificates as text",
        ],
        references: [
            "Josefsson, RFC 4648: The Base16, Base32, and Base64 Data Encodings, 2006",
            "Yergeau, RFC 3629: UTF-8, a transformation format of ISO 10646, 2003",
        ],
        workedExample:
            'For "Man" the bytes are 4d 61 6e, the 24-bit word splits into 19 22 5 46, and those map to "TWFu".',
    },
};

export default module;
