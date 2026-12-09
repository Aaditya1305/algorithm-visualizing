/**
 * binary-golay-code.ts - Binary Golay Code (23, 12, 7)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The binary Golay code packs 12 message bits into 23 code bits. It is a
 * perfect code with minimum distance 7, so it can correct any pattern of up
 * to 3 flipped bits. Encoding multiplies the message polynomial by a
 * degree-11 generator polynomial over GF(2). Decoding takes the remainder
 * (the syndrome) modulo that generator and looks up the unique error pattern
 * of weight at most 3 that produces it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for encoding by polynomial multiplication, O(1) per decode
 *          after a one-time O(2^11) syndrome table build
 *   Space: O(2^11) for the syndrome table, O(n) for the display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the 23 code bits; row 1 holds the 12 message bits.
 *   - Bits touched by the current step are highlighted.
 *   - The final frame reports the recovered message.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const N = 23;
const K = 12;
/** x^11 + x^10 + x^6 + x^5 + x^4 + x^2 + 1, a generator of the Golay code. */
const GENERATOR = 0b110001110101;

/** Degree of a GF(2) polynomial stored as a bit mask. */
function degree(value: number): number {
    let d = -1;
    let v = value;
    while (v > 0) {
        v >>>= 1;
        d += 1;
    }
    return d;
}

/** Remainder of a divided by g over GF(2). */
function polyMod(a: number, g: number): number {
    let r = a;
    const dg = degree(g);
    while (r > 0 && degree(r) >= dg) {
        r ^= g << (degree(r) - dg);
    }
    return r;
}

/** Exact quotient of a by g over GF(2), assuming g divides a. */
function polyDiv(a: number, g: number): number {
    let r = a;
    let q = 0;
    const dg = degree(g);
    while (r > 0 && degree(r) >= dg) {
        const shift = degree(r) - dg;
        q ^= 1 << shift;
        r ^= g << shift;
    }
    return q;
}

/** Multiply two GF(2) polynomials. */
function polyMul(a: number, b: number): number {
    let result = 0;
    for (let i = 0; i <= degree(b); i += 1) {
        if (((b >> i) & 1) === 1) result ^= a << i;
    }
    return result;
}

const syndromeTable = new Map<number, number>();

/** Fill the syndrome table with every error pattern of weight at most three. */
function ensureSyndromeTable(): void {
    if (syndromeTable.size > 0) return;
    const add = (mask: number): void => {
        syndromeTable.set(polyMod(mask, GENERATOR), mask);
    };
    add(0);
    for (let i = 0; i < N; i += 1) add(1 << i);
    for (let i = 0; i < N; i += 1) {
        for (let j = i + 1; j < N; j += 1) add((1 << i) | (1 << j));
    }
    for (let i = 0; i < N; i += 1) {
        for (let j = i + 1; j < N; j += 1) {
            for (let k = j + 1; k < N; k += 1) add((1 << i) | (1 << j) | (1 << k));
        }
    }
}

/** Build the two rows of display cells. */
function makeCells(code: number, message: number, active: Set<number> = new Set()): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i < N; i += 1) {
        const bit = (code >> i) & 1;
        cells.push({
            id: `code-${i}`,
            type: "cell" as const,
            label: String(bit),
            value: bit,
            state: active.has(i) ? "active" : bit === 1 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, bit },
        });
    }
    for (let i = 0; i < K; i += 1) {
        const bit = (message >> i) & 1;
        cells.push({
            id: `msg-${i}`,
            type: "cell" as const,
            label: String(bit),
            value: bit,
            state: bit === 1 ? "highlight" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: i, bit },
        });
    }
    return cells;
}

/** The Golay encode-and-decode generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { message?: number; errors?: number[] } | null) ?? {};
    const rawMessage = typeof task.message === "number" ? Math.floor(task.message) : 0b101101101011;
    const message = rawMessage & ((1 << K) - 1);
    const errors = Array.isArray(task.errors)
        ? task.errors.filter((e) => Number.isInteger(e) && e >= 0 && e < N)
        : [0, 5, 17];
    const errorMask = errors.reduce((mask, e) => mask | (1 << e), 0);
    ensureSyndromeTable();

    let step = 0;
    let codeword = 0;

    yield {
        stepNumber: step,
        entities: makeCells(0, message),
        edges: [],
        description: `Binary Golay code: generator ${GENERATOR.toString(2)}, message ${message.toString(2).padStart(K, "0")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword: 0, errors: [...errors] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(0, message),
        edges: [],
        description: `Message polynomial has degree ${degree(message)} with ${message.toString(2).split("1").length - 1} nonzero term(s).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword: 0, errors: [...errors] },
    };
    step += 1;

    let work = 0;
    for (let i = 0; i < K; i += 1) {
        if (((message >> i) & 1) === 0) continue;
        work ^= GENERATOR << i;
        yield {
            stepNumber: step,
            entities: makeCells(work, message, new Set([i])),
            edges: [],
            description: `Message bit ${i} is set, so xor the generator shifted by ${i} into the product.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: 2, cols: N, message, codeword: work, partial: work, shift: i, errors: [...errors] },
        };
        step += 1;
    }

    codeword = work;
    yield {
        stepNumber: step,
        entities: makeCells(codeword, message),
        edges: [],
        description: `Encoded codeword ${codeword.toString(2).padStart(N, "0")} has weight ${codeword.toString(2).split("1").length - 1}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword, errors: [...errors] },
    };
    step += 1;

    const received = codeword ^ errorMask;
    yield {
        stepNumber: step,
        entities: makeCells(received, message, new Set(errors)),
        edges: [],
        description: `Channel flipped ${errors.length} bit(s) at positions ${errors.join(", ") || "none"}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword, received, errors: [...errors] },
    };
    step += 1;

    const syndrome = polyMod(received, GENERATOR);
    yield {
        stepNumber: step,
        entities: makeCells(received, message),
        edges: [],
        description: `Received word has syndrome ${syndrome.toString(2).padStart(11, "0")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword, received, syndrome, errors: [...errors] },
    };
    step += 1;

    const errorPattern = syndromeTable.get(syndrome) ?? 0;
    const patternBits: number[] = [];
    for (let i = 0; i < N; i += 1) if (((errorPattern >> i) & 1) === 1) patternBits.push(i);
    yield {
        stepNumber: step,
        entities: makeCells(received, message, new Set(patternBits)),
        edges: [],
        description: `Syndrome lookup returns the weight-${patternBits.length} error pattern at positions ${patternBits.join(", ") || "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword, received, syndrome, errorPattern, errors: [...errors] },
    };
    step += 1;

    const corrected = received ^ errorPattern;
    yield {
        stepNumber: step,
        entities: makeCells(corrected, message),
        edges: [],
        description: `After xoring out the pattern the codeword is ${corrected === codeword ? "restored exactly" : "still damaged"}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { rows: 2, cols: N, message, codeword, received, corrected, errorPattern, errors: [...errors] },
    };
    step += 1;

    const recovered = polyDiv(corrected, GENERATOR);
    yield {
        stepNumber: step,
        entities: makeCells(corrected, recovered),
        edges: [],
        description: `Dividing the corrected codeword by the generator recovers message ${recovered.toString(2).padStart(K, "0")}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { rows: 2, cols: N, message, recovered, codeword, corrected, errors: [...errors] },
    };
}

/** The binary Golay code module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Golay codeword is a message polynomial times a fixed generator polynomial. Because the generator divides the received word cleanly exactly when no bit flipped, the leftover remainder, called the syndrome, depends only on the error pattern. The code is perfect: there are exactly as many syndromes as there are patterns of weight at most three, so each syndrome names one error pattern and correction is a lookup.",
        invariants: [
            "Every codeword is a multiple of the generator polynomial over GF(2).",
            "The syndrome of a codeword is zero, and the syndrome of a received word equals that of its error pattern.",
            "Distinct error patterns of weight at most three have distinct syndromes.",
        ],
        correctness:
            "Encoding produces c = m g, so c has remainder zero modulo g. If the channel adds an error e, the received word is c xor e and its remainder is the remainder of e, because the c term vanishes. The minimum distance of the code is seven, so the balls of radius three around codewords are disjoint. The 2048 patterns of weight at most three exactly fill the 2048 possible syndromes, making the lookup table a bijection; the decoded word is therefore always the nearest codeword when at most three bits flipped.",
        complexityRationale:
            "Multiplying a 12-bit message by a degree-11 generator takes at most 12 shifted xors, and each polynomial remainder step lowers the degree, so encoding and syndrome computation are O(n^2) in the code length. Building the syndrome table enumerates O(n^3) patterns once, after which decoding is constant time. The table needs 2^11 entries.",
        uses: [
            "Deep-space and satellite communications",
            "Error correction in flash memory controllers",
            "Teaching perfect codes and algebraic decoding",
            "Short-block protection where low latency matters",
        ],
        references: [
            "Golay, Notes on Digital Coding, Proceedings of the IRE, 1949",
            "MacWilliams and Sloane, The Theory of Error-Correcting Codes, Chapter 20",
        ],
        workedExample:
            "With message 101101101011 the product with the generator is a 23-bit codeword. Flipping bits 0, 5, and 17 leaves a syndrome that the table maps back to exactly those three positions; xoring them out restores the codeword, and dividing by the generator returns the original message.",
    },
    id: "binary-golay-code",
    name: "Binary Golay Code",
    category: "cryptography-security",
    complexity: { time: "O(n^2) encode, O(1) decode", space: "O(2^11)" },
    defaultInput: { message: 0b101101101011, errors: [0, 5, 17] },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the degree-eleven generator polynomial of the Golay code",
        "write the twelve-bit message as a binary polynomial",
        "multiply the message polynomial by the generator",
        "the product is a twenty-three-bit codeword",
        "transmit it and let up to three bits flip",
        "compute the syndrome as the remainder modulo the generator",
        "look up the unique error pattern of weight at most three",
        "xor the pattern out to recover the codeword",
        "done: divide by the generator to read back the message",
    ],
};

export default module;
