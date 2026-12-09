/**
 * utf8-encoding.ts - Encode Unicode code points as UTF-8 bytes.
 *
 * UTF-8 is a variable-width encoding. A code point is written as one to four
 * bytes: the leading byte carries a prefix that announces the width, and every
 * continuation byte is marked with a leading 10 and holds six payload bits.
 * ASCII stays a single byte, which is what makes UTF-8 backward compatible.
 *
 *   Time:  O(n) for n code points
 *   Space: O(n) for the produced bytes
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function hex(value: number, width = 2): string {
    return value.toString(16).toUpperCase().padStart(width, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "A¢€😀";
    // Normalize lone surrogates the way a real UTF-8 encoder does.
    const codePoints = Array.from(text).map((ch) => {
        const cp = ch.codePointAt(0) ?? 0;
        return cp >= 0xd800 && cp <= 0xdfff ? 0xfffd : cp;
    });

    const emitted: number[] = [];
    let active = -1;
    let activeByte = -1;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        codePoints.forEach((cp, index) => {
            const state: EntityState = index === active ? "active" : index < active ? "sorted" : "idle";
            entities.push(cell(0, index, String.fromCodePoint(cp), cp, state));
        });
        emitted.forEach((byte, index) => {
            entities.push(cell(1, index, hex(byte), byte, index === activeByte ? "comparing" : "sorted"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { bytes: emitted.slice(), ...meta },
        };
    };

    yield frame(`Encode "${text}" (${codePoints.length} code point(s)) as UTF-8.`, 0);
    step += 1;

    for (let index = 0; index < codePoints.length; index += 1) {
        const cp = codePoints[index] ?? 0;
        active = index;
        activeByte = -1;
        const width = cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
        yield frame(`Code point U+${hex(cp, 4)} needs ${width} byte(s).`, 1, { codePoint: cp, width });
        step += 1;

        const bytes: number[] = [];
        if (width === 1) {
            bytes.push(cp);
        } else if (width === 2) {
            bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
        } else if (width === 3) {
            bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        } else {
            bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
        }

        const lead = bytes[0] ?? 0;
        emitted.push(lead);
        activeByte = emitted.length - 1;
        yield frame(`Leading byte ${hex(lead)}: its prefix announces a width of ${width}.`, 2);
        step += 1;

        for (let index2 = 1; index2 < bytes.length; index2 += 1) {
            const byte = bytes[index2] ?? 0;
            emitted.push(byte);
            activeByte = emitted.length - 1;
            yield frame(`Continuation byte ${hex(byte)}: 10 followed by six payload bits.`, 3);
            step += 1;
        }

        activeByte = -1;
        yield frame(`Advance past code point ${index + 1} of ${codePoints.length}.`, 4);
        step += 1;
    }

    active = -1;
    const shown = emitted.map((byte) => hex(byte)).join(" ");
    yield frame(`Done: ${emitted.length} byte(s): ${shown}.`, 5, { byteCount: emitted.length });
}

const module: AlgorithmModule = {
    id: "utf8-encoding",
    name: "UTF-8 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "A¢€😀" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty byte list and the first code point",
        "choose the width from the code point's magnitude, one to four bytes",
        "write the leading byte with its width prefix and high bits",
        "write each continuation byte as 10 followed by six bits",
        "advance to the next code point and repeat until the end",
        "done: return the UTF-8 byte sequence",
    ],
    education: {
        intuition:
            "UTF-8 stores common ASCII characters in one byte and spends more bytes only on larger code points. The first byte tells a decoder how many bytes belong together, and the remaining bytes are tagged so a decoder can never mistake them for the start of a new character.",
        invariants: [
            "Every emitted continuation byte has the high bits 10.",
            "The leading byte's prefix uniquely determines the total width.",
            "The payload bits, read most significant first, reassemble the original code point.",
        ],
        correctness:
            "For each width the prefix bits and the six-bit payload groups partition the code point exactly. Concatenating the groups reconstructs the binary value, and the prefixes make the byte stream self-delimiting, so a decoder recovers the same code points in order.",
        complexityRationale:
            "Each code point is visited once and produces at most four bytes, so the total work and output size are linear in the number of code points.",
        uses: [
            "Text files and network protocols that need ASCII compatibility",
            "Serializing strings without a fixed-width character assumption",
            "Teaching prefix codes and bit manipulation",
        ],
        references: [
            "Pike and Thompson, Hello World, or, How to squeeze a character into 8 bits, 1993",
            "RFC 3629, UTF-8, a transformation format of ISO 10646",
        ],
        workedExample:
            "The character ¢ is U+00A2, between 0x80 and 0x7FF, so it needs two bytes. The leading byte is 110 followed by the top five bits 00010, giving 0xC2, and the continuation byte is 10 followed by the low six bits 100010, giving 0xA2. The pair C2 A2 decodes back to U+00A2.",
    },
};

export default module;
