/**
 * vdf-wesolowski.ts - Wesolowski Verifiable Delay Function
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A verifiable delay function forces a solver to spend T sequential squarings
 * before it can produce a result, yet lets anyone verify the result quickly.
 * The evaluation computes y = x^(2^T) mod N by repeatedly squaring. Wesolowski
 * observes that a short proof is enough: hash the statement to a prime l,
 * compute pi = x^(floor(2^T / l)) mod N, and check that pi^l times x^(2^T mod l)
 * equals y mod N. The verifier does two short exponentiations instead of T
 * squarings. This is a teaching model with small numbers, not a hardened
 * time-lock.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) sequential squarings to evaluate, O(log T) to verify
 *   Space: O(1) big integers plus O(T) displayed history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the little-endian bytes of the current value.
 *   - The active value is yellow during squaring and green once verified.
 *   - Metadata tracks the iteration, the challenge prime, and the verdict.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface VdfInput {
    x?: number;
    modulus?: number;
    t?: number;
}

/** Square-and-multiply modular exponentiation on big integers. */
function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = 1n;
    let factor = base % modulus;
    let power = exponent;
    while (power > 0n) {
        if ((power & 1n) === 1n) {
            result = (result * factor) % modulus;
        }
        factor = (factor * factor) % modulus;
        power >>= 1n;
    }
    return result;
}

/** Trial-division primality test, adequate for the small challenge range. */
function isPrime(value: number): boolean {
    if (value < 2) return false;
    for (let divisor = 2; divisor * divisor <= value; divisor += 1) {
        if (value % divisor === 0) return false;
    }
    return true;
}

/** Smallest prime at or above the given value. */
function nextPrime(value: number): number {
    let candidate = Math.max(2, Math.floor(value));
    while (!isPrime(candidate)) candidate += 1;
    return candidate;
}

/** Deterministically derive the challenge prime from the statement. */
function challengePrime(x: bigint, y: bigint, modulus: bigint, t: number): number {
    const mixed = Number((x ^ (y & 0xffffn) ^ (modulus & 0xffn) ^ BigInt(t * 2654435761)) % 1000n);
    return nextPrime(2 + (Math.abs(mixed) % 400));
}

/** Little-endian byte expansion used for display. */
function toBytes(value: bigint, length: number): number[] {
    const bytes: number[] = [];
    let rest = value;
    for (let i = 0; i < length; i += 1) {
        bytes.push(Number(rest & 0xffn));
        rest >>= 8n;
    }
    return bytes;
}

/** Number of bytes needed to display any residue modulo the given modulus. */
function byteLength(modulus: bigint): number {
    return Math.max(1, Math.ceil(modulus.toString(2).length / 8));
}

function makeBars(bytes: number[], state: EntityState): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "bar" as const,
        label: value.toString(16).padStart(2, "0"),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Wesolowski VDF generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VdfInput | null) ?? {};
    const x = BigInt(Math.max(2, Math.floor(Number(task.x ?? 3)) || 3));
    const modulus = BigInt(Math.max(15, Math.floor(Number(task.modulus ?? 10403)) || 10403));
    const t = Math.max(1, Math.min(256, Math.floor(Number(task.t ?? 64)) || 64));
    const width = byteLength(modulus);

    let y = x % modulus;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "idle"),
        edges: [],
        description: `Evaluating y = x^(2^${t}) mod ${modulus} starting from x = ${x} with y = ${y}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", t, modulus: modulus.toString(), y: y.toString(), iteration: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "idle"),
        edges: [],
        description: `Set y to x = ${y} before the repeated squaring.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "seed", t, modulus: modulus.toString(), y: y.toString(), iteration: 0 },
    };
    step += 1;

    for (let iteration = 1; iteration <= t; iteration += 1) {
        y = (y * y) % modulus;
        yield {
            stepNumber: step,
            entities: makeBars(toBytes(y, width), "comparing"),
            edges: [],
            description: `Squaring ${iteration} of ${t}: y = ${y}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "square", t, modulus: modulus.toString(), y: y.toString(), iteration },
        };
        step += 1;
    }

    const prime = challengePrime(x, y, modulus, t);
    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "active"),
        edges: [],
        description: `Hashed the statement to the challenge prime l = ${prime}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { phase: "challenge", t, modulus: modulus.toString(), y: y.toString(), challenge: prime },
    };
    step += 1;

    const power = 1n << BigInt(t);
    const remainder = power % BigInt(prime);
    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "active"),
        edges: [],
        description: `Computed r = 2^${t} mod ${prime} = ${remainder}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "remainder", t, modulus: modulus.toString(), y: y.toString(), challenge: prime, r: remainder.toString() },
    };
    step += 1;

    const quotient = power / BigInt(prime);
    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "active"),
        edges: [],
        description: `Computed q = floor(2^${t} / ${prime}) = ${quotient}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { phase: "quotient", t, modulus: modulus.toString(), y: y.toString(), challenge: prime, r: remainder.toString(), q: quotient.toString() },
    };
    step += 1;

    const proof = modPow(x, quotient, modulus);
    yield {
        stepNumber: step,
        entities: makeBars(toBytes(proof, width), "highlight"),
        edges: [],
        description: `Computed the proof pi = x^q mod ${modulus} = ${proof} by square-and-multiply.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { phase: "proof", t, modulus: modulus.toString(), y: y.toString(), challenge: prime, r: remainder.toString(), proof: proof.toString() },
    };
    step += 1;

    const left = (modPow(proof, BigInt(prime), modulus) * modPow(x, remainder, modulus)) % modulus;
    const verified = left === y;
    yield {
        stepNumber: step,
        entities: makeBars(toBytes(left, width), verified ? "sorted" : "error"),
        edges: [],
        description: `Verifier checked pi^l times x^r = ${left} against y = ${y}: ${verified ? "accepted" : "rejected"}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { phase: "verify", t, modulus: modulus.toString(), y: y.toString(), challenge: prime, r: remainder.toString(), proof: proof.toString(), verified },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(toBytes(y, width), "sorted"),
        edges: [],
        description: `Done: output y = ${y} with a ${verified ? "valid" : "invalid"} Wesolowski proof.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { phase: "done", t, modulus: modulus.toString(), y: y.toString(), challenge: prime, r: remainder.toString(), proof: proof.toString(), verified },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some computations cannot be sped up by adding machines: each squaring depends on the previous one. A VDF turns that into a service by making the result checkable. The evaluator does T unavoidable squarings, and the verifier uses a short proof to confirm the answer without repeating them.",
        invariants: [
            "After k squarings the running value equals x^(2^k) modulo N.",
            "The proof satisfies pi = x^(floor(2^T / l)) for the challenge prime l.",
            "The verifier's identity pi^l times x^r equals y holds because l q + r = 2^T.",
        ],
        correctness:
            "By induction each squaring replaces y by y squared, so after T iterations y equals x^(2^T). Writing 2^T as l q + r gives x^(2^T) = (x^q)^l times x^r, which is exactly pi^l times x^r. Therefore a correct proof always passes. A wrong output or proof makes the two sides differ with overwhelming probability modulo N, so the check rejects it.",
        complexityRationale:
            "Evaluation performs exactly T squarings, which are inherently sequential. The prover adds one exponentiation with an exponent of about T bits, and the verifier does two exponentiations with short exponents, so verification is polylogarithmic in T. Space is constant big integers aside from the displayed history.",
        uses: [
            "Beacon outputs that nobody can bias or predict early",
            "Proof-of-delay and leader-election randomness in blockchains",
            "Resource-efficient timestamps in distributed protocols",
        ],
        references: [
            "Wesolowski, Efficient Verifiable Delay Functions, EUROCRYPT 2019",
            "Boneh, Bonneau, Bunz, Fisch, Wesolowski, Verifiable Delay Functions, CRYPTO 2018",
        ],
        workedExample:
            "With x = 3, N = 10403, and T = 4 the squarings give 9, 81, 6561, and 9510. The challenge prime is derived from that statement, then q and r split 16 as l q + r. The proof pi = 3^q satisfies pi^l times 3^r = 9510, so the verifier accepts using two short exponentiations instead of repeating the four squarings.",
    },
    id: "vdf-wesolowski",
    name: "Wesolowski Verifiable Delay Function",
    category: "cryptography-security",
    complexity: { time: "O(T) evaluate, O(log T) verify", space: "O(1)" },
    defaultInput: { x: 3, modulus: 10403, t: 64 },
    visualType: "array",
    run,
    pseudocode: [
        "choose a modulus N, a base x, and a delay parameter T",
        "set y to x",
        "repeat T times: replace y by y squared modulo N",
        "derive a prime challenge l from a hash of x, y, N, and T",
        "compute r as two to the T modulo l",
        "compute q as floor of two to the T divided by l",
        "compute the proof pi as x to the q modulo N",
        "verify that pi to the l times x to the r equals y modulo N",
        "done: report y and whether the proof verified",
    ],
};

export default module;
