/**
 * xxtea-cipher.ts - Corrected Block TEA (XXTEA)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * XXTEA is a variable-length block cipher built from 32-bit additions, xors,
 * shifts, and rotations. Unlike a fixed Feistel network it treats the whole
 * block as one array of n words, so the same code encrypts any length from two
 * words up. The round count adapts to the block: six plus fifty-two over n.
 * Each round mixes every word with its two neighbors and one word of the
 * 128-bit key, selected by bits of the running sum. Decryption runs the rounds
 * backward with the same mixing expression.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * rounds) with rounds about 6 + 52/n, so O(n) plus a constant
 *   Space: O(n) for the word array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per 32-bit word of the block.
 *   - The word being mixed is yellow; finished words are green.
 *   - Metadata tracks the phase, round, running sum, and key index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DELTA = 0x9e3779b9;

interface XxteaInput {
    text?: string;
    words?: number[];
    key?: number[];
}

/** Pack bytes little-endian into 32-bit words. */
function bytesToWords(bytes: number[]): number[] {
    const padded = [...bytes];
    while (padded.length % 4 !== 0) padded.push(0);
    while (padded.length < 8) padded.push(0);
    const words: number[] = [];
    for (let i = 0; i < padded.length; i += 4) {
        words.push(
            ((padded[i] ?? 0) |
                ((padded[i + 1] ?? 0) << 8) |
                ((padded[i + 2] ?? 0) << 16) |
                ((padded[i + 3] ?? 0) << 24)) >>> 0,
        );
    }
    return words;
}

/** Unpack words back into bytes, little-endian. */
function wordsToBytes(words: number[]): number[] {
    const bytes: number[] = [];
    for (const word of words) {
        bytes.push(word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff);
    }
    return bytes;
}

/** The shared mixing expression MX from the XXTEA round. */
function mix(sum: number, y: number, z: number, key: number): number {
    return (
        ((((z >>> 5) ^ (y << 2)) + ((y >>> 3) ^ (z << 4))) ^
            ((sum ^ y) + (key ^ z))) >>> 0
    );
}

/** Encrypt one block of words in place, returning the new array. */
function encryptWords(input: number[], keyWords: number[]): number[] {
    const v = [...input];
    const n = v.length;
    if (n < 2) return v;
    const rounds = 6 + Math.floor(52 / n);
    let sum = 0;
    let z = v[n - 1] ?? 0;
    for (let round = 0; round < rounds; round += 1) {
        sum = (sum + DELTA) >>> 0;
        const e = (sum >>> 2) & 3;
        let p = 0;
        for (; p < n - 1; p += 1) {
            const y = v[p + 1] ?? 0;
            const mx = mix(sum, y, z, keyWords[(p & 3) ^ e] ?? 0);
            z = ((v[p] ?? 0) + mx) >>> 0;
            v[p] = z;
        }
        const y = v[0] ?? 0;
        const mx = mix(sum, y, z, keyWords[(p & 3) ^ e] ?? 0);
        z = ((v[n - 1] ?? 0) + mx) >>> 0;
        v[n - 1] = z;
    }
    return v;
}

/** Decrypt one block of words in place, returning the new array. */
function decryptWords(input: number[], keyWords: number[]): number[] {
    const v = [...input];
    const n = v.length;
    if (n < 2) return v;
    const rounds = 6 + Math.floor(52 / n);
    let sum = (rounds * DELTA) >>> 0;
    let y = v[0] ?? 0;
    for (let round = 0; round < rounds; round += 1) {
        const e = (sum >>> 2) & 3;
        let p = n - 1;
        for (; p > 0; p -= 1) {
            const z = v[p - 1] ?? 0;
            const mx = mix(sum, y, z, keyWords[(p & 3) ^ e] ?? 0);
            y = ((v[p] ?? 0) - mx) >>> 0;
            v[p] = y;
        }
        const z = v[n - 1] ?? 0;
        const mx = mix(sum, y, z, keyWords[(p & 3) ^ e] ?? 0);
        y = ((v[0] ?? 0) - mx) >>> 0;
        v[0] = y;
        sum = (sum - DELTA) >>> 0;
    }
    return v;
}

/** Build one bar per word. */
function makeBars(words: number[], active: number, done: boolean): VisualEntity[] {
    return words.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index === active) state = "comparing";
        else if (index < active) state = "visited";
        return {
            id: `word-${index}`,
            type: "bar",
            label: (value >>> 0).toString(16).padStart(8, "0"),
            value: value >>> 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The XXTEA generator: encrypt, then decrypt to show the round trip. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as XxteaInput | null) ?? {};
    const bytes = typeof task.text === "string"
        ? Array.from(task.text, (character) => character.charCodeAt(0) & 0xff)
        : Array.isArray(task.words)
            ? task.words.flatMap((word) => [word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff])
            : [0x54, 0x68, 0x65, 0x20, 0x71, 0x75, 0x69, 0x63, 0x6b];
    const plain = bytesToWords(bytes);
    const keyWords = Array.isArray(task.key) && task.key.length >= 4
        ? task.key.slice(0, 4).map((word) => word >>> 0)
        : [0x01234567, 0x89abcdef, 0xfedcba98, 0x76543210];
    const rounds = 6 + Math.floor(52 / plain.length);

    const meta = (phase: string, round: number, sum: number, e: number, words: number[]) => ({
        phase,
        round,
        rounds,
        sum,
        e,
        words: [...words],
        key: [...keyWords],
    });

    yield {
        stepNumber: 0,
        entities: makeBars(plain, -1, false),
        edges: [],
        description: `Packed ${bytes.length} byte(s) into ${plain.length} word(s); each block runs ${rounds} rounds.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta("encrypt", 0, 0, 0, plain),
    };
    let step = 1;
    yield {
        stepNumber: step,
        entities: makeBars(plain, -1, false),
        edges: [],
        description: `Round count is 6 + floor(52 / ${plain.length}) = ${rounds}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta("encrypt", 0, 0, 0, plain),
    };
    step += 1;

    let working = [...plain];
    let sum = 0;
    let z = working[working.length - 1] ?? 0;
    for (let round = 0; round < rounds; round += 1) {
        sum = (sum + DELTA) >>> 0;
        const e = (sum >>> 2) & 3;
        yield {
            stepNumber: step,
            entities: makeBars(working, -1, false),
            edges: [],
            description: `Encrypt round ${round + 1}: sum is 0x${sum.toString(16)} and key index e is ${e}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta("encrypt", round + 1, sum, e, working),
        };
        step += 1;

        let p = 0;
        for (; p < working.length - 1; p += 1) {
            const y = working[p + 1] ?? 0;
            const mx = mix(sum, y, z, keyWords[(p & 3) ^ e] ?? 0);
            z = ((working[p] ?? 0) + mx) >>> 0;
            working[p] = z;
        }
        const lastY = working[0] ?? 0;
        const lastMx = mix(sum, lastY, z, keyWords[(p & 3) ^ e] ?? 0);
        z = ((working[working.length - 1] ?? 0) + lastMx) >>> 0;
        working[working.length - 1] = z;

        yield {
            stepNumber: step,
            entities: makeBars(working, -1, false),
            edges: [],
            description: `Mixed all ${working.length} words with their neighbors and the selected key word.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta("encrypt", round + 1, sum, e, working),
        };
        step += 1;
    }

    const cipher = [...working];
    yield {
        stepNumber: step,
        entities: makeBars(cipher, -1, false),
        edges: [],
        description: "Encryption finished; every word stayed inside 32 bits.",
        codeLineNumber: 4,
        layout: "array",
        meta: meta("encrypt", rounds, sum, (sum >>> 2) & 3, cipher),
    };
    step += 1;

    let recovered = [...cipher];
    let dsum = (rounds * DELTA) >>> 0;
    let y = recovered[0] ?? 0;
    for (let round = 0; round < rounds; round += 1) {
        const e = (dsum >>> 2) & 3;
        let p = recovered.length - 1;
        for (; p > 0; p -= 1) {
            const zPrev = recovered[p - 1] ?? 0;
            const mx = mix(dsum, y, zPrev, keyWords[(p & 3) ^ e] ?? 0);
            y = ((recovered[p] ?? 0) - mx) >>> 0;
            recovered[p] = y;
        }
        const zLast = recovered[recovered.length - 1] ?? 0;
        const mx = mix(dsum, y, zLast, keyWords[(p & 3) ^ e] ?? 0);
        y = ((recovered[0] ?? 0) - mx) >>> 0;
        recovered[0] = y;
        dsum = (dsum - DELTA) >>> 0;

        yield {
            stepNumber: step,
            entities: makeBars(recovered, 0, false),
            edges: [],
            description: `Decrypt round ${round + 1} undoes the mix with sum 0x${dsum.toString(16)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta("decrypt", round + 1, dsum, e, recovered),
        };
        step += 1;
    }

    const matches = recovered.every((word, index) => word === (plain[index] ?? 0));
    yield {
        stepNumber: step,
        entities: makeBars(recovered, -1, true),
        edges: [],
        description: matches
            ? `Decryption recovered the original ${wordsToBytes(plain).length} bytes exactly.`
            : "Decryption did not match the original block.",
        codeLineNumber: 6,
        layout: "array",
        meta: { ...meta("decrypt", rounds, 0, 0, recovered), recovered: wordsToBytes(recovered), matches },
    };
}

/** The XXTEA module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Treat the block as a row of words and stir it like a pot: each word borrows bits from its left neighbor, its right neighbor, and one key word. Because the block length is a parameter, the same recipe works for short and long messages, and the number of rounds shrinks as the block grows so the total work stays linear.",
        invariants: [
            "Every word is masked to 32 bits after each arithmetic step.",
            "The running sum advances by the constant delta each round.",
            "The key index depends only on the word position and two bits of the sum.",
        ],
        correctness:
            "Each encryption round is a sequence of additions of a value that depends on the current neighbors, and every addition modulo 2 to the 32 is reversible by subtraction. Running the rounds in reverse order with the same neighbor values therefore inverts the encryption exactly, which is why decrypting the ciphertext returns the original words.",
        complexityRationale:
            "A round touches each of the n words once, and the number of rounds is 6 + floor(52/n). The product n times rounds is at most 6n + 52, so the time is O(n). The word array and the key are the only storage, giving O(n) space.",
        uses: [
            "Lightweight encryption where code size matters",
            "Teaching ARX design and variable-length block ciphers",
            "Embedded and microcontroller settings without hardware crypto",
        ],
        references: [
            "Wheeler and Needham, TEA, a Tiny Encryption Algorithm, 1994",
            "Needham and Wheeler, Tea Extensions, 1997 (XXTEA description)",
            "Schneier, Applied Cryptography, section on TEA and its variants",
        ],
        workedExample:
            "With a four-word key and a block of four words, rounds is 6 + 13 = 19. The first round adds delta to the sum, picks key index e from the sum, mixes word 0 with words 1 and 3, and so on around the block. Nineteen rounds later the words look unrelated to the input, and running the inverse nineteen rounds restores them.",
    },
    id: "xxtea-cipher",
    name: "XXTEA Block Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "The quick brown fox", key: [0x01234567, 0x89abcdef, 0xfedcba98, 0x76543210] },
    visualType: "array",
    run,
    pseudocode: [
        "read the message words and the four-word key",
        "set the round count to six plus fifty-two divided by the word count",
        "for each round: add delta to the sum and select the key word index e",
        "for each word p, mix it with the previous word, the next word, and the key",
        "finish the round by mixing the last word with the first, keeping every word 32-bit",
        "reverse the rounds with the same mixing to decrypt",
        "done: report the ciphertext and the recovered plaintext",
    ],
};

export default module;
