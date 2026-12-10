/**
 * base58-encoding.ts - Base58 encoding with the Bitcoin alphabet.
 *
 * Base58 treats the whole message as one big integer and converts it to radix
 * 58 by repeated division. The alphabet drops the easily confused characters
 * 0, O, I, and l. Leading zero bytes carry no value, so each one is written as
 * the digit '1' and restored in front of the converted digits.
 *
 *   Time:  O(n²) for n input bytes with schoolbook big-integer division
 *   Space: O(n) for the packed integer and the output digits
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function cell(row: number, col: number, label: string, state: EntityState = "idle", value: string = label): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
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

function toBytes(text: string): number[] {
    return Array.from(new TextEncoder().encode(text));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello World";
    const bytes = toBytes(text);

    let step = 0;
    let leadingZeros = 0;
    let value = 0n;
    const digits: string[] = [];
    let quotient = 0n;
    let remainder = 0n;
    let phase = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        text.split("").forEach((char, index) => {
            entities.push(cell(0, index, char, index < phase ? "sorted" : "idle", char));
        });
        bytes.forEach((byte, index) => {
            const state: EntityState = index < leadingZeros ? "highlight" : index === leadingZeros ? "comparing" : "idle";
            entities.push(cell(1, index, byte.toString(16).padStart(2, "0"), state, String(byte)));
        });
        digits.forEach((digit, index) => {
            entities.push(cell(2, index, digit, "sorted"));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { quotient: quotient.toString(), remainder: remainder.toString(), digits: digits.join(""), ...meta },
        };
    };

    yield frame(`Encode "${text}" (${bytes.length} byte(s)) as Base58.`, 0, { bytes: bytes.length });
    step += 1;

    while (leadingZeros < bytes.length && bytes[leadingZeros] === 0) leadingZeros += 1;
    const zeroOnes = "1".repeat(leadingZeros);
    yield frame(
        leadingZeros === 0
            ? "No leading zero bytes, so no leading '1' digits are needed."
            : `${leadingZeros} leading zero byte(s) become ${zeroOnes}.`,
        1,
        { leadingZeros, zeroOnes },
    );
    step += 1;

    for (let index = leadingZeros; index < bytes.length; index += 1) {
        value = value * 256n + BigInt(bytes[index] ?? 0);
    }
    yield frame(`Pack the remaining bytes into the integer ${value.toString()}.`, 2, { value: value.toString() });
    step += 1;

    phase = bytes.length;
    let guard = 0;
    while (value > 0n && guard < 10000) {
        guard += 1;
        yield frame(`The integer ${value.toString()} is still positive, so divide again.`, 3, { value: value.toString() });
        step += 1;

        remainder = value % 58n;
        quotient = value / 58n;
        yield frame(`${value.toString()} = 58 × ${quotient.toString()} + ${remainder.toString()}.`, 4, {
            quotient: quotient.toString(),
            remainder: remainder.toString(),
        });
        step += 1;

        const digit = ALPHABET[Number(remainder)] ?? "";
        digits.push(digit);
        value = quotient;
        yield frame(`Remainder ${remainder.toString()} is digit '${digit}'.`, 5, { digit });
        step += 1;
    }

    const result = zeroOnes + digits.slice().reverse().join("");
    yield frame(`Reverse the digits, restore the ones, and return "${result}".`, 6, {
        result,
        base58: result,
        length: result.length,
    });
}

const module: AlgorithmModule = {
    id: "base58-encoding",
    name: "Base58 Encoding",
    category: "string",
    complexity: { time: "O(n²)", space: "O(n)" },
    defaultInput: { text: "Hello World" },
    visualType: "grid",
    run,
    pseudocode: [
        "read the input text as UTF-8 bytes",
        "count leading zero bytes; each maps to the digit '1'",
        "pack the remaining bytes into one big integer",
        "while the integer is greater than zero:",
        "divide it by 58 and keep the quotient and remainder",
        "record the alphabet digit for the remainder",
        "reverse the digits, restore the leading ones, and return",
    ],
    education: {
        intuition:
            "Base58 is positional notation in radix 58 viewed from the other end: instead of packing bits in groups, it treats the message as a huge number and peels off one base-58 digit at a time with division. The alphabet omits characters that look alike, which makes the result easier to read aloud and retype.",
        invariants: [
            "The packed integer equals the original byte string interpreted in base 256.",
            "After each division, 58 times the quotient plus the remainder equals the previous integer.",
            "The number of leading '1' digits equals the number of leading zero bytes.",
        ],
        correctness:
            "Repeated division records the least significant base-58 digit first, and the quotient shrinks strictly until it is zero, so reversing the recorded digits gives the standard representation of the packed integer. Leading zero bytes are value-free in base 256 and are restored as leading '1' digits, which is exactly their base-58 image.",
        complexityRationale:
            "The message is treated as one big integer of n bytes. Each division scans the integer, and there are about n·log(256)/log(58) digits, so a schoolbook implementation costs O(n²) time. The integer and the digit list each hold O(n) data.",
        uses: [
            "Bitcoin addresses and keys",
            "Short identifiers that avoid ambiguous characters",
            "Human-transcribed hashes",
        ],
        references: [
            "Nakamoto, Bitcoin: A Peer-to-Peer Electronic Cash System, 2008",
            "IEEE 754 / positional numeral systems, radix conversion",
        ],
        workedExample:
            'The one-byte message 0x61 is the integer 97. Dividing by 58 gives quotient 1 and remainder 39, whose digit is "g"; the quotient 1 is digit "2", so the reversed result is "2g". A leading zero byte would add a "1" in front.',
    },
};

export default module;
