/**
 * magma-gost-cipher.ts - Magma Block Cipher (GOST 28147-89)
 *
 * Magma is the 64-bit Feistel cipher standardized in Russia as GOST 28147-89
 * and later as GOST R 34.12-2015. It uses a 256-bit key split into eight
 * 32-bit subkeys, 32 Feistel rounds, an eight-nibble S-box substitution, and a
 * rotate-left by 11. The subkey order is K0..K7 three times followed by
 * K7..K0. This is an educational model: the round structure is faithful, but
 * it makes no claim of production security.
 *
 * Time:  O(1) for a fixed 32-round block transformation
 * Space: O(1) state plus the 32 round keys
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SBOX: number[][] = [
    [12, 4, 6, 2, 10, 5, 11, 9, 14, 8, 13, 7, 0, 3, 15, 1],
    [6, 8, 2, 3, 9, 10, 5, 12, 1, 14, 4, 7, 11, 13, 0, 15],
    [11, 3, 5, 8, 2, 15, 10, 13, 14, 1, 7, 4, 12, 9, 6, 0],
    [12, 8, 2, 1, 13, 4, 15, 6, 7, 0, 10, 5, 3, 14, 9, 11],
    [7, 15, 5, 10, 8, 1, 6, 13, 0, 9, 3, 14, 11, 4, 2, 12],
    [5, 13, 15, 6, 9, 2, 12, 10, 11, 7, 8, 1, 4, 3, 14, 0],
    [8, 14, 2, 5, 6, 9, 1, 12, 15, 4, 11, 0, 13, 10, 3, 7],
    [1, 7, 14, 13, 0, 5, 8, 3, 4, 15, 10, 6, 9, 12, 11, 2],
];

const ROUNDS = 32;

const u32 = (value: number): number => value >>> 0;

function substitute(value: number): number {
    let out = 0;
    for (let i = 0; i < 8; i += 1) {
        const nibble = (value >>> (4 * i)) & 0xf;
        out = (out | ((SBOX[i]?.[nibble] ?? 0) << (4 * i))) >>> 0;
    }
    return out;
}

/** Round function: add the subkey, substitute nibbles, rotate left by 11. */
function roundFunction(value: number, subkey: number): number {
    const sum = u32(value + subkey);
    const substituted = substitute(sum);
    return u32((substituted << 11) | (substituted >>> 21));
}

function crypt(left: number, right: number, keys: number[]): [number, number] {
    let a = u32(left);
    let b = u32(right);
    for (let round = 0; round < ROUNDS; round += 1) {
        const next = a;
        a = b;
        b = u32(next ^ roundFunction(b, keys[round] ?? 0));
    }
    return [b, a];
}

/** Expand eight 32-bit key words into the 32-round subkey sequence. */
export function expandKey(keyWords: number[]): number[] {
    const words = Array.from({ length: 8 }, (_, i) => u32(keyWords[i] ?? 0));
    const order: number[] = [];
    for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i < 8; i += 1) order.push(words[i] ?? 0);
    }
    for (let i = 7; i >= 0; i -= 1) order.push(words[i] ?? 0);
    return order;
}

export function encryptBlock(left: number, right: number, roundKeys: number[]): [number, number] {
    return crypt(left, right, roundKeys);
}

export function decryptBlock(left: number, right: number, roundKeys: number[]): [number, number] {
    return crypt(left, right, [...roundKeys].reverse());
}

interface MagmaInput {
    left?: number;
    right?: number;
    key?: number[];
}

function bytesOf(word: number): number[] {
    const value = u32(word);
    return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function blockCells(left: number, right: number, activeRound: number): VisualEntity[] {
    const rows: Array<[string, number[]]> = [
        ["left", bytesOf(left)],
        ["right", bytesOf(right)],
    ];
    const entities: VisualEntity[] = [];
    rows.forEach(([role, bytes], row) => {
        bytes.forEach((byte, col) => {
            const state: EntityState = activeRound >= 0 && row === 1 && col === 3 ? "active" : activeRound >= 0 ? "visited" : "idle";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: byte.toString(16).toUpperCase().padStart(2, "0"),
                value: byte,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, role },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MagmaInput | null) ?? {};
    const key = Array.isArray(task.key) && task.key.length > 0
        ? Array.from({ length: 8 }, (_, i) => u32(task.key?.[i] ?? 0))
        : [0x01020304, 0x05060708, 0x090a0b0c, 0x0d0e0f10, 0x11121314, 0x15161718, 0x191a1b1c, 0x1d1e1f20];
    const left = u32(typeof task.left === "number" ? task.left : 0xfedcba98);
    const right = u32(typeof task.right === "number" ? task.right : 0x76543210);
    const roundKeys = expandKey(key);
    const [cipherLeft, cipherRight] = encryptBlock(left, right, roundKeys);
    const [backLeft, backRight] = decryptBlock(cipherLeft, cipherRight, roundKeys);

    let step = 0;
    let currentLeft = left;
    let currentRight = right;
    const push = (codeLineNumber: number, description: string, activeRound: number, meta: Record<string, number | string | boolean | number[]>): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: blockCells(currentLeft, currentRight, activeRound),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(0, `Split the 64-bit block into left ${left.toString(16)} and right ${right.toString(16)}.`, -1, {
        phase: "init", rows: 2, cols: 4, left, right, round: 0,
    });
    yield push(1, `Expanded the 256-bit key into eight 32-bit subkeys K0..K7.`, -1, {
        phase: "key", rows: 2, cols: 4, subkeys: [...key], round: 0,
    });
    yield push(2, "Round key order is K0..K7 three times, then K7..K0 for the last eight rounds.", -1, {
        phase: "schedule", rows: 2, cols: 4, keyOrder: roundKeys.slice(0, 8), round: 0,
    });

    for (let round = 0; round < ROUNDS; round += 1) {
        const subkey = roundKeys[round] ?? 0;
        if (round === 0) {
            yield push(3, `Round 1 add: right half plus subkey ${subkey.toString(16)} modulo 2^32.`, round, {
                phase: "add", rows: 2, cols: 4, round, subkey, left: currentLeft, right: currentRight,
            });
            yield push(4, `Round 1 substitute: eight nibbles through the S-boxes, then rotate left 11.`, round, {
                phase: "substitute", rows: 2, cols: 4, round, subkey, left: currentLeft, right: currentRight,
            });
        }
        const nextLeft = currentRight;
        const nextRight = u32(currentLeft ^ roundFunction(currentRight, subkey));
        currentLeft = nextLeft;
        currentRight = nextRight;
        yield push(5, `Round ${round + 1}: XOR with the left half and swap; subkey ${subkey.toString(16)}.`, round, {
            phase: "round", rows: 2, cols: 4, round: round + 1, subkey, left: currentLeft, right: currentRight,
        });
    }

    currentLeft = cipherLeft;
    currentRight = cipherRight;
    yield push(6, `After 32 rounds the final swap gives ciphertext ${cipherLeft.toString(16)} ${cipherRight.toString(16)}.`, -1, {
        phase: "ciphertext", rows: 2, cols: 4, left: cipherLeft, right: cipherRight, round: ROUNDS,
    });

    currentLeft = backLeft;
    currentRight = backRight;
    yield push(7, `Reversed key order decrypts to ${backLeft.toString(16)} ${backRight.toString(16)}: round trip ${backLeft === left && backRight === right}.`, -1, {
        phase: "done",
        rows: 2,
        cols: 4,
        left: backLeft,
        right: backRight,
        roundTrip: backLeft === left && backRight === right,
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Magma is a Feistel network: each round keeps the left half, transforms the right half with a subkey, and XORs the result into the left before swapping. The nonlinear part is a nibble-wise S-box lookup, and a rotate-left mixes the eight substituted nibbles across the word. Reversing the subkey order undoes the whole chain because every round is invertible.",
        invariants: [
            "The block is always two 32-bit halves and each round swaps them.",
            "Every round uses one of the 32 scheduled subkeys in a fixed order.",
            "The round function is add-substitute-rotate, applied only to the right half.",
            "Decryption is the same network with the subkey order reversed.",
        ],
        correctness:
            "A Feistel round maps (L, R) to (R, L XOR f(R, K)). Applying the same round with the same K to the result gives back (L, R) up to the swap, because the right half is unchanged and XORing f(R, K) twice cancels. Running all 32 rounds in reverse order with reversed subkeys therefore recovers the plaintext, and the final swap restores the original orientation. The S-box and rotation need only be deterministic functions, not invertible, for this argument.",
        complexityRationale:
            "The number of rounds is fixed at 32 regardless of input size, and each round performs constant work on 32-bit words, so a block transformation is constant time. Storage is the eight key words, 32 scheduled subkeys, and two block halves.",
        uses: [
            "Teaching Feistel structure with a non-Western standardized cipher",
            "Comparing key-schedule designs across block ciphers",
            "Explaining why decryption reuses the encryption circuit",
        ],
        references: [
            "GOST R 34.12-2015, Information Technology - Cryptographic Protection of Information - Block Ciphers",
            "GOST 28147-89, Cryptographic Transformation Algorithm (historical specification)",
            "Schneier, Applied Cryptography, chapter on GOST",
        ],
        workedExample:
            "Starting from left fedcba98 and right 76543210, round one adds K0 to the right half, substitutes each nibble, rotates left 11, and XORs with the left half before swapping. After 32 rounds the halves are swapped once more to form the ciphertext. Feeding that ciphertext back with K7..K0 reversed returns fedcba98 and 76543210.",
    },
    id: "magma-gost-block-cipher",
    name: "Magma Block Cipher (GOST)",
    category: "cryptography-security",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        left: 0xfedcba98,
        right: 0x76543210,
        key: [0x01020304, 0x05060708, 0x090a0b0c, 0x0d0e0f10, 0x11121314, 0x15161718, 0x191a1b1c, 0x1d1e1f20],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the 64-bit block into two 32-bit halves",
        "derive eight 32-bit subkeys from the 256-bit key",
        "repeat the key order K0..K7 three times, then K7..K0",
        "add the round subkey to the right half modulo 2^32",
        "substitute each nibble through its S-box and rotate left 11",
        "xor with the left half and swap the halves",
        "after 32 rounds swap once more to form the ciphertext",
        "decrypt with the reversed key order and confirm the round trip",
    ],
};

export default module;
