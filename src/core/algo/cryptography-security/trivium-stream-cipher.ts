/**
 * trivium-stream-cipher.ts - Trivium Stream Cipher (Teaching Model)
 *
 * Trivium keeps three nonlinear feedback shift registers of 93, 84, and 111
 * bits. Each clock produces one keystream bit by XORing one tap from every
 * register, then shifts feedback into the front of each register. The key and
 * IV are loaded directly, 1152 warm-up clocks mix them, and the resulting
 * keystream is XORed with the message. This module is a bit-level teaching
 * model, not a hardened cryptographic implementation.
 *
 * Time:  O(n) for n keystream bits
 * Space: O(1) internal state plus O(n) output
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const A_LEN = 93;
const B_LEN = 84;
const C_LEN = 111;
const WARMUP = 1152;

interface Registers {
    a: number[];
    b: number[];
    c: number[];
}

interface BitTrace {
    bit: number;
    a: string;
    b: string;
    c: string;
}

interface TriviumInput {
    key?: number[];
    iv?: number[];
    length?: number;
    message?: number[];
}

function initialize(keyBits: number[], ivBits: number[]): Registers {
    const a = new Array<number>(A_LEN).fill(0);
    const b = new Array<number>(B_LEN).fill(0);
    const c = new Array<number>(C_LEN).fill(0);
    for (let i = 0; i < 80; i += 1) {
        a[i] = (keyBits[i] ?? 0) & 1;
        b[i] = (ivBits[i] ?? 0) & 1;
    }
    c[108] = 1;
    c[109] = 1;
    c[110] = 1;
    return { a, b, c };
}

/** Clock all three registers once and return the keystream bit. */
function clockRegisters(registers: Registers): number {
    const { a, b, c } = registers;
    const t1 = (a[65] ?? 0) ^ (a[92] ?? 0);
    const t2 = (b[68] ?? 0) ^ (b[83] ?? 0);
    const t3 = (c[65] ?? 0) ^ (c[110] ?? 0);
    const z = t1 ^ t2 ^ t3;
    const n1 = t1 ^ ((a[90] ?? 0) & (a[91] ?? 0)) ^ (b[77] ?? 0);
    const n2 = t2 ^ ((b[81] ?? 0) & (b[82] ?? 0)) ^ (c[86] ?? 0);
    const n3 = t3 ^ ((c[108] ?? 0) & (c[109] ?? 0)) ^ (a[68] ?? 0);
    a.pop();
    a.unshift(n3);
    b.pop();
    b.unshift(n1);
    c.pop();
    c.unshift(n2);
    return z;
}

function bitsToHex(bits: number[]): string {
    let hex = "";
    for (let i = 0; i < bits.length; i += 4) {
        let nibble = 0;
        for (let j = 0; j < 4; j += 1) {
            nibble = (nibble << 1) | ((bits[i + j] ?? 0) & 1);
        }
        hex += nibble.toString(16).toUpperCase();
    }
    return hex;
}

function traceKeystream(keyBits: number[], ivBits: number[], length: number): BitTrace[] {
    const registers = initialize(keyBits, ivBits);
    for (let i = 0; i < WARMUP; i += 1) {
        clockRegisters(registers);
    }
    const traces: BitTrace[] = [];
    for (let i = 0; i < Math.max(0, Math.trunc(length)); i += 1) {
        const bit = clockRegisters(registers);
        traces.push({
            bit,
            a: bitsToHex(registers.a),
            b: bitsToHex(registers.b),
            c: bitsToHex(registers.c),
        });
    }
    return traces;
}

/** Generate a Trivium keystream of the requested bit length. */
export function triviumKeystream(keyBits: number[], ivBits: number[], length: number): number[] {
    return traceKeystream(keyBits, ivBits, length).map((trace) => trace.bit);
}

function bitBars(bits: number[], state: EntityState): VisualEntity[] {
    return bits.map((bit, index) => ({
        id: `bit-${index}`,
        type: "bar" as const,
        label: String(bit),
        value: bit,
        state: index === bits.length - 1 ? "active" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, bit },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TriviumInput | null) ?? {};
    const key = Array.isArray(task.key) && task.key.length > 0
        ? Array.from({ length: 80 }, (_, i) => (task.key?.[i] ?? 0) & 1)
        : Array.from({ length: 80 }, (_, i) => ((i * 31 + 7) ^ (i >> 2)) & 1);
    const iv = Array.isArray(task.iv) && task.iv.length > 0
        ? Array.from({ length: 80 }, (_, i) => (task.iv?.[i] ?? 0) & 1)
        : Array.from({ length: 80 }, (_, i) => ((i * 17 + 3) ^ (i >> 1)) & 1);
    const length = typeof task.length === "number" ? Math.max(1, Math.min(64, Math.trunc(task.length))) : 16;
    const message = Array.isArray(task.message) && task.message.length >= length
        ? task.message.slice(0, length).map((bit) => bit & 1)
        : Array.from({ length }, (_, i) => (i * 5 + 1) & 1);

    const traces = traceKeystream(key, iv, length);
    const stream = traces.map((trace) => trace.bit);
    const ciphertext = message.map((bit, i) => bit ^ (stream[i] ?? 0));
    const recovered = ciphertext.map((bit, i) => bit ^ (stream[i] ?? 0));

    let step = 0;
    const push = (codeLineNumber: number, description: string, bits: number[], state: EntityState, meta: Record<string, number | string | boolean | number[] | string[]>): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: bitBars(bits, state),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta,
        };
        step += 1;
        return frame;
    };

    yield push(0, "Empty registers and keystream; waiting for the key and IV.", [], "idle", { phase: "init", length });
    yield push(1, "Loaded 80 key bits and 80 IV bits, set the three constant bits, and ran 1152 warm-up clocks.", [], "visited", { phase: "warmup", warmup: WARMUP });
    yield push(2, `Generating ${length} keystream bit(s), one clock at a time.`, [], "comparing", { phase: "generate", length });

    for (let i = 0; i < traces.length; i += 1) {
        const trace = traces[i];
        if (!trace) continue;
        yield push(
            3,
            `Clock ${i + 1}: taps give keystream bit ${trace.bit}; registers are now A=${trace.a} B=${trace.b} C=${trace.c}.`,
            stream.slice(0, i + 1),
            "idle",
            { phase: "clock", index: i, keystream: stream.slice(0, i + 1), regA: trace.a, regB: trace.b, regC: trace.c },
        );
    }

    yield push(4, `XORed the ${length}-bit keystream with the message to produce the ciphertext.`, ciphertext, "sorted", { phase: "encrypt", ciphertext, message });
    yield push(5, `XORed the ciphertext with the same keystream and recovered the message: ${recovered.join("") === message.join("")}.`, recovered, "sorted", {
        phase: "done",
        ciphertext,
        recovered,
        roundTrip: recovered.join("") === message.join(""),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Trivium spreads the key and IV across three shift registers of different lengths, then lets each register feed its neighbors through nonlinear taps. Every clock emits one keystream bit and shifts new feedback into each register, so a single bit of state influences later output many clocks later. XORing that stream with the message gives encryption, and XORing again gives decryption.",
        invariants: [
            "The registers always hold exactly 93, 84, and 111 bits.",
            "Each keystream bit is the XOR of one tap from each register.",
            "The three feedback values depend on the current register contents plus one AND term each.",
            "XORing the same keystream twice restores the original message.",
        ],
        correctness:
            "The generator is deterministic: the same key, IV, and clock count always produce the same register contents and therefore the same keystream bits. Because ciphertext is message XOR keystream and XOR is its own inverse, applying the identical stream a second time returns each message bit exactly. The warm-up phase only changes the starting state, not this argument, so encryption and decryption remain inverse operations.",
        complexityRationale:
            "Each clock performs a constant amount of work on fixed-size registers, so n keystream bits cost linear time. The registers occupy constant space; only the produced keystream and ciphertext grow with n.",
        uses: [
            "Teaching how nonlinear feedback shift registers generate a keystream",
            "Comparing lightweight stream ciphers with block-cipher modes",
            "Illustrating why warm-up rounds are needed before output",
        ],
        references: [
            "De Canniere and Preneel, Trivium Specifications, eSTREAM submission, 2005",
            "Klein, Stream Ciphers, Springer, 2013, chapter on Trivium",
        ],
        workedExample:
            "With the default 80-bit key and IV, the registers warm up for 1152 clocks with output discarded. The first output clock then XORs tap bits from all three registers to give the first keystream bit, shifts feedback into each register, and repeats. The sixteen keystream bits XOR with the default message, and the same stream XORed again returns that message.",
    },
    id: "trivium-stream-cipher",
    name: "Trivium Stream Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: {
        key: Array.from({ length: 80 }, (_, i) => ((i * 31 + 7) ^ (i >> 2)) & 1),
        iv: Array.from({ length: 80 }, (_, i) => ((i * 17 + 3) ^ (i >> 1)) & 1),
        length: 16,
        message: Array.from({ length: 16 }, (_, i) => (i * 5 + 1) & 1),
    },
    visualType: "array",
    run,
    pseudocode: [
        "load the 80-bit key and 80-bit IV into the three registers",
        "set the three constant bits and warm up for 1152 clocks",
        "for each requested keystream bit",
        "compute the taps, emit their XOR, and shift the registers",
        "xor the keystream with the message to encrypt or decrypt",
        "report the keystream and confirm the round trip",
    ],
};

export default module;
