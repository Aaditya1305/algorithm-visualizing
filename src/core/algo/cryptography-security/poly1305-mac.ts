/**
 * poly1305-mac.ts - Poly1305 One-Time MAC
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Poly1305 is a one-time authenticator built from arithmetic modulo the prime
 * 2^130 - 5. A 32-byte key splits into r, clamped to clear selected bits, and
 * s. The message is cut into sixteen-byte little-endian blocks, each block is
 * treated as a number with an extra high bit appended, and the accumulator is
 * repeatedly added to the block and multiplied by r. Adding s and keeping the
 * low 128 bits gives the tag. Reusing a key for two messages breaks the scheme,
 * so it is a one-time MAC and not a general-purpose hash.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n message bytes   Space: O(1) state plus the message
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the message bytes; the active block is highlighted.
 *   - The accumulator, r, s, and final tag appear in the frame metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const PRIME = (1n << 130n) - 5n;
const MASK128 = (1n << 128n) - 1n;
/** Clamp mask from RFC 8439: clears the low bits of every 32-bit limb. */
const CLAMP = 0x0ffffffc0ffffffc0ffffffc0fffffffn;
const BLOCK = 16;

function bytesToBig(bytes: number[], offset: number, length: number): bigint {
    let value = 0n;
    for (let i = 0; i < length; i += 1) {
        value |= BigInt((bytes[offset + i] ?? 0) & 0xff) << BigInt(8 * i);
    }
    return value;
}

function bigToBytes(value: bigint, length: number): number[] {
    const out: number[] = [];
    for (let i = 0; i < length; i += 1) {
        out.push(Number((value >> BigInt(8 * i)) & 0xffn));
    }
    return out;
}

/** Compute the sixteen-byte Poly1305 tag for a 32-byte key and a message. */
export function poly1305Tag(key: number[], message: number[]): number[] {
    const r = bytesToBig(key, 0, BLOCK) & CLAMP;
    const s = bytesToBig(key, BLOCK, BLOCK);
    let accumulator = 0n;
    for (let offset = 0; offset < message.length; offset += BLOCK) {
        const length = Math.min(BLOCK, message.length - offset);
        const block = bytesToBig(message, offset, length) + (1n << BigInt(8 * length));
        accumulator = ((accumulator + block) * r) % PRIME;
    }
    return bigToBytes((accumulator + s) & MASK128, BLOCK);
}

/** Constant-time-style comparison of a candidate tag with the computed tag. */
export function poly1305Verify(key: number[], message: number[], tag: number[]): boolean {
    const expected = poly1305Tag(key, message);
    if (expected.length !== tag.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i += 1) diff |= (expected[i] ?? 0) ^ (tag[i] ?? 0);
    return diff === 0;
}

function hex(value: bigint): string {
    return value.toString(16).padStart(32, "0");
}

function byteHex(value: number): string {
    return (value & 0xff).toString(16).toUpperCase().padStart(2, "0");
}

function makeBars(bytes: number[], from: number, to: number): VisualEntity[] {
    return bytes.map((value, index) => {
        const state: EntityState = index >= from && index < to ? "active" : index < from ? "sorted" : "idle";
        return {
            id: `byte-${index}`,
            type: "bar" as const,
            label: byteHex(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, block: Math.floor(index / BLOCK) },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { key?: number[]; message?: number[] } | null) ?? {};
    const key = Array.isArray(task.key) && task.key.length >= 32
        ? task.key.slice(0, 32).map((v) => v & 0xff)
        : Array.from({ length: 32 }, (_, i) => i);
    const message = Array.isArray(task.message)
        ? task.message.map((v) => v & 0xff)
        : [..."Poly1305 one-time MAC"].map((ch) => ch.charCodeAt(0));

    const r = bytesToBig(key, 0, BLOCK) & CLAMP;
    const s = bytesToBig(key, BLOCK, BLOCK);
    let accumulator = 0n;
    const tag = poly1305Tag(key, message);

    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        from: number,
        to: number,
        extra: Record<string, string | number | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(message, from, to),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                r: hex(r),
                s: hex(s),
                accumulator: hex(accumulator),
                tag: tag.map(byteHex).join(""),
                messageLength: message.length,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield push(0, "Clamp the first sixteen key bytes into r by clearing the prescribed bit positions.", 0, 0, { phase: "r" });
    yield push(1, `Keep the last sixteen key bytes as s = ${hex(s)}.`, 0, 0, { phase: "s" });
    yield push(2, "Set the accumulator to zero before absorbing any block.", 0, 0, { phase: "init" });

    for (let offset = 0; offset < message.length; offset += BLOCK) {
        const length = Math.min(BLOCK, message.length - offset);
        const blockValue = bytesToBig(message, offset, length);
        yield push(3, `Block ${offset / BLOCK} spans bytes ${offset} to ${offset + length - 1}.`, offset, offset + length, {
            phase: "block",
            blockIndex: offset / BLOCK,
            blockLength: length,
        });
        const block = blockValue + (1n << BigInt(8 * length));
        yield push(4, `Append the high bit above the block, giving ${block.toString(16).toUpperCase()}.`, offset, offset + length, {
            phase: "add",
            blockIndex: offset / BLOCK,
            block: block.toString(16),
        });
        accumulator = ((accumulator + block) * r) % PRIME;
        yield push(5, `Accumulator = (accumulator + block) * r mod 2^130 - 5 = ${hex(accumulator)}.`, offset, offset + length, {
            phase: "multiply",
            blockIndex: offset / BLOCK,
        });
    }

    yield push(6, `Add s and keep the low 128 bits to form the tag ${tag.map(byteHex).join("")}.`, 0, 0, { phase: "finalize" });
    yield push(7, `Done: the sixteen-byte tag authenticates the ${message.length}-byte message.`, 0, 0, { phase: "done" });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Poly1305 evaluates a polynomial over a huge prime. Each message block is a coefficient, the secret r is the evaluation point, and the secret s is an added constant. Changing any block changes the polynomial value, and without r an attacker cannot predict the new tag. The modulus 2^130 - 5 is close to a power of two, which makes reduction fast in software.",
        invariants: [
            "r is clamped so several low bits of each limb are zero, which simplifies multiplication.",
            "The accumulator is always reduced modulo 2^130 - 5 and never negative.",
            "Each block contributes one extra high bit at its byte length, so trailing zeros still matter.",
            "The final tag is the low 128 bits of accumulator plus s.",
        ],
        correctness:
            "The accumulator after i blocks equals the sum over blocks of (block_j plus its high bit) times r to the power i minus j, all modulo the prime. Adding s and truncating to 128 bits yields the tag. Because the modulus is prime and r is nonzero, distinct messages give distinct polynomials of bounded degree, so a forged tag requires guessing r or s. The companion test recomputes the same polynomial by explicit powers of r, which is a different code path from the block-by-block Horner update.",
        complexityRationale:
            "Each message byte is read once and each block performs one big-integer multiply and reduction, so time is linear in the message length; the state is a handful of big integers of fixed size.",
        uses: [
            "Authenticating AEAD ciphertexts alongside ChaCha20",
            "Fast message authentication on 64-bit CPUs",
            "Teaching one-time MACs and polynomial evaluation"
        ],
        references: [
            "Bernstein, The Poly1305-AES message-authentication code, 2005",
            "RFC 8439, ChaCha20 and Poly1305 for IETF Protocols"
        ],
        workedExample:
            "With the default key the first block is multiplied by the clamped r and reduced. The next block continues from that accumulator, exactly like Horner's rule. Because a fresh key is required per message, reusing this key would let an attacker solve for r from two tags.",
    },
    id: "poly1305-mac",
    name: "Poly1305 One-Time MAC",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        key: Array.from({ length: 32 }, (_, i) => i),
        message: [..."Poly1305 one-time MAC"].map((ch) => ch.charCodeAt(0)),
    },
    visualType: "array",
    run,
    pseudocode: [
        "clamp the first sixteen key bytes into r",
        "keep the last sixteen key bytes as s",
        "set the accumulator to zero",
        "for each sixteen-byte block of the message",
        "add the block as a little-endian number plus one bit above it",
        "multiply by r modulo 2^130 - 5",
        "after the last block add s and keep the low 128 bits",
        "done: output the sixteen-byte tag",
    ],
};

export default module;
