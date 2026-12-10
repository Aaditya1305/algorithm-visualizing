/**
 * verifiable-delay-function.ts - Wesolowski Verifiable Delay Function
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A VDF forces even a powerful adversary to spend real sequential time, yet
 * lets anyone check the answer quickly. The input x is squared T times modulo
 * an RSA modulus N whose factorization is unknown, giving y = x^(2^T). The
 * prover also publishes pi = x^(floor(2^T / l)) for a prime challenge l hashed
 * from the statement. Since 2^T = q l + r, a verifier only needs to check
 * pi^l * x^r = y, a handful of modular multiplications instead of T squarings.
 *
 * This is a teaching scale: T is small enough to draw, and the modulus is a
 * toy product of two primes. Real deployments use a 2048-bit N and T in the
 * millions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) modular squarings to evaluate, O(T) more to build the proof
 *   Space: O(1) beyond the current value
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per protocol value, one column per symbol, value, and note.
 *   - Each squaring updates the y row; proof bits update the pi row.
 *   - The final check row turns green when the verification identity holds.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Square-and-multiply modular exponentiation. */
export function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = Math.max(0, Math.trunc(exponent));
    while (e > 0) {
        if (e & 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

/** Compute y = x^(2^T) by T sequential squarings, recording every value. */
export function evaluateVdf(
    x: number,
    delay: number,
    modulus: number,
): { y: number; squares: number[] } {
    const squares: number[] = [];
    let y = ((x % modulus) + modulus) % modulus;
    for (let i = 0; i < delay; i += 1) {
        y = (y * y) % modulus;
        squares.push(y);
    }
    return { y, squares };
}

/** 2^T modulo m by repeated doubling, exact for any T. */
export function powerOfTwoMod(delay: number, modulus: number): number {
    let value = 1 % modulus;
    for (let i = 0; i < delay; i += 1) value = (value * 2) % modulus;
    return value;
}

const CHALLENGE_PRIMES = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31];

/** Derive the prime challenge from the statement, deterministically. */
export function deriveChallenge(x: number, y: number, delay: number, modulus: number): number {
    let hash = 0x811c9dc5;
    for (const value of [x, y, delay, modulus]) {
        hash = Math.imul(hash ^ (value >>> 0), 0x01000193) >>> 0;
        hash = (hash ^ (hash >>> 15)) >>> 0;
    }
    return CHALLENGE_PRIMES[hash % CHALLENGE_PRIMES.length] ?? 3;
}

/** Quotient, remainder, and the proof pi = x^q. */
export function buildProof(
    x: number,
    delay: number,
    challenge: number,
    modulus: number,
): { q: number; r: number; pi: number } {
    const power = Math.pow(2, delay);
    const q = Math.floor(power / challenge);
    const r = power % challenge;
    return { q, r, pi: modPow(x, q, modulus) };
}

/** Square-and-multiply ladder for the proof exponent, bit by bit. */
export function proofLadder(
    x: number,
    q: number,
    modulus: number,
): { bits: number[]; values: number[] } {
    const bits =
        q === 0
            ? []
            : q
                  .toString(2)
                  .split("")
                  .map((bit) => Number(bit));
    let value = 1;
    const values: number[] = [];
    for (const bit of bits) {
        value = (value * value) % modulus;
        if (bit === 1) value = (value * x) % modulus;
        values.push(value);
    }
    return { bits, values };
}

/** Check pi^l * x^r = y modulo N. */
export function verifyVdf(
    x: number,
    y: number,
    pi: number,
    challenge: number,
    delay: number,
    modulus: number,
): boolean {
    const r = powerOfTwoMod(delay, challenge);
    const left = (modPow(pi, challenge, modulus) * modPow(x, r, modulus)) % modulus;
    return left === y % modulus;
}

const ROWS = ["N", "x", "T", "y", "l", "q", "r", "pi", "pi^l", "x^r", "product", "check"];

function makeCells(
    values: Array<number | null>,
    accepted: boolean,
    final: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    values.forEach((value, row) => {
        const filled = value !== null;
        const isCheck = row === 11;
        const state: EntityState = !filled
            ? "unvisited"
            : isCheck && final
              ? accepted
                  ? "sorted"
                  : "error"
              : "active";
        const cells: Array<string | number> = [
            ROWS[row] ?? "",
            value ?? "-",
            isCheck ? "verification" : row >= 8 ? "check value" : "protocol",
        ];
        for (let col = 0; col < 3; col += 1) {
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(cells[col] ?? ""),
                value: cells[col] ?? "",
                state: col === 0 ? state : col === 1 && filled ? state : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    role: ["symbol", "value", "note"][col] ?? "value",
                    symbol: ROWS[row] ?? "",
                },
            });
        }
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { x?: number; delay?: number; modulus?: number } | null) ?? {};
    const modulus =
        typeof task.modulus === "number" && task.modulus > 4 ? Math.trunc(task.modulus) : 10403;
    const x = typeof task.x === "number" ? ((Math.trunc(task.x) % modulus) + modulus) % modulus : 2;
    const delay =
        typeof task.delay === "number" ? Math.max(1, Math.min(30, Math.trunc(task.delay))) : 16;

    const { y, squares } = evaluateVdf(x, delay, modulus);
    const challenge = deriveChallenge(x, y, delay, modulus);
    const { q, r, pi } = buildProof(x, delay, challenge, modulus);
    const ladder = proofLadder(x, q, modulus);
    const piL = modPow(pi, challenge, modulus);
    const xR = modPow(x, r, modulus);
    const product = (piL * xR) % modulus;
    const accepted = verifyVdf(x, y, pi, challenge, delay, modulus);

    const values: Array<number | null> = [
        modulus,
        x,
        delay,
        x,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
    ];
    let step = 0;
    const push = (
        codeLineNumber: number,
        description: string,
        final: boolean,
        meta: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(values, accepted, final),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: ROWS.length,
                cols: 3,
                modulus,
                x,
                delay,
                y,
                challenge,
                q,
                r,
                pi,
                accepted,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Evaluate x^(2^T) with x = ${x}, T = ${delay}, and modulus N = ${modulus}.`,
        false,
        { phase: "init", square: 0 },
    );
    for (let i = 0; i < squares.length; i += 1) {
        values[3] = squares[i] ?? 0;
        yield push(1, `Squaring ${i + 1}: y becomes ${squares[i]} modulo ${modulus}.`, false, {
            phase: "square",
            square: i + 1,
        });
    }
    yield push(2, `After ${delay} squarings y = ${y} is the VDF output.`, false, {
        phase: "output",
    });
    values[4] = challenge;
    yield push(3, `Hash the statement into the prime challenge l = ${challenge}.`, false, {
        phase: "challenge",
    });
    values[5] = q;
    values[6] = r;
    yield push(4, `Write 2^T = q l + r with q = ${q} and r = ${r}.`, false, { phase: "quotient" });
    if (ladder.values.length === 0) {
        values[7] = pi;
        yield push(5, `The quotient is zero, so the proof is pi = 1.`, false, {
            phase: "proof",
            bit: -1,
        });
    } else {
        for (let i = 0; i < ladder.values.length; i += 1) {
            values[7] = ladder.values[i] ?? 1;
            yield push(
                5,
                `Proof ladder bit ${ladder.bits[i]} gives pi = ${ladder.values[i]} after ${i + 1} step(s).`,
                false,
                {
                    phase: "proof",
                    bit: i,
                    proofBits: ladder.bits,
                },
            );
        }
    }
    values[8] = piL;
    values[9] = xR;
    values[10] = product;
    values[11] = accepted ? 1 : 0;
    yield push(
        6,
        accepted
            ? `Check pi^l * x^r = ${piL} * ${xR} = ${product} equals y = ${y}.`
            : `Check fails: pi^l * x^r = ${product} but y = ${y}.`,
        false,
        { phase: "verify", piL, xR, product },
    );
    yield push(
        7,
        accepted
            ? `Done: the proof verifies in a handful of multiplications.`
            : `Done: the proof is rejected.`,
        true,
        {
            phase: "done",
            piL,
            xR,
            product,
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some computations are inherently sequential: each squaring needs the one before it, so adding machines does not make them finish sooner. A VDF turns that into a useful primitive by making the answer publicly checkable. The prover does the T squarings and also publishes a compressed quotient of the exponent; the verifier checks an algebraic identity that only holds if the quotient was computed honestly.",
        invariants: [
            "The output always satisfies y = x^(2^T) modulo N.",
            "The challenge l is a prime derived from the statement.",
            "The proof equals x to the quotient of 2^T by l.",
            "The verifier checks pi^l * x^r = y with r = 2^T mod l.",
        ],
        correctness:
            "Because 2^T = q l + r, raising the proof to l gives x^(q l) and multiplying by x^r gives x^(2^T), which is exactly y. So an honest proof always passes. Soundness rests on the adaptive root assumption in a group of unknown order: if a cheating prover could produce two different valid proofs for the same statement and challenge, dividing them would yield a nontrivial l-th root of unity, which is believed hard without the factorization of N. The sequential squaring cannot be shortcut without knowing the order of the group, which is why the delay is real.",
        complexityRationale:
            "Evaluation performs exactly T modular squarings. Building the proof in this teaching implementation is a square-and-multiply ladder over the quotient, about log2(q) = T steps, and verification is one exponentiation by the small prime l plus one by r, both fast. Only a constant number of residues are stored, so the space is O(1).",
        uses: [
            "Public randomness beacons that nobody can bias or rush",
            "Verifiable leader election and lotteries in blockchains",
            "Proof-of-elapsed-time style timestamping",
        ],
        references: [
            "Boneh, Bünz, and Fisch, A Survey of Two Verifiable Delay Functions, 2018",
            "Wesolowski, Efficient Verifiable Delay Functions, EUROCRYPT 2019",
            "Pietrzak, Simple Verifiable Delay Functions, ITCS 2019",
        ],
        workedExample:
            "Let N = 10403, x = 2, and T = 4. Four squarings give 2^16 = 65536 = 3118 modulo 10403. With challenge l = 3, 2^4 = 16 = 5 * 3 + 1, so q = 5 and r = 1. The proof is 2^5 = 32, and verification computes 32^3 * 2 = 32768 * 2 = 1559 * 2 = 3118 modulo 10403, which matches y.",
    },
    id: "verifiable-delay-function",
    name: "Wesolowski Verifiable Delay Function",
    category: "cryptography-security",
    complexity: { time: "O(T)", space: "O(1)" },
    defaultInput: { x: 2, delay: 16, modulus: 10403 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the modulus N, the input x, and the delay T",
        "repeat T times: square the current value modulo N",
        "the result y is x raised to 2^T",
        "derive a prime challenge l from N, x, y, and T",
        "compute q = floor(2^T / l) and r = 2^T mod l",
        "build the proof pi = x^q by square-and-multiply",
        "verify that pi^l * x^r equals y modulo N",
        "done: accept when the proof checks out",
    ],
};

export default module;
