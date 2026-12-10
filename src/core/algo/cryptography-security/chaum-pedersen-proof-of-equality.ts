/**
 * chaum-pedersen-proof-of-equality.ts - Chaum-Pedersen Proof of Equal Logarithms
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given generators g and h of a prime-order group and public values y1 and y2,
 * the prover convinces a verifier that y1 = g^x and y2 = h^x for the same
 * secret x, without revealing x. The prover commits to t1 = g^k and t2 = h^k,
 * the verifier supplies a challenge c, and the prover answers with the single
 * scalar s = k + c x. Both verification equations use the same s, which is
 * what ties the two discrete logarithms together. Two accepting transcripts
 * with different challenges reveal x, so the proof is sound as well as
 * complete and zero knowledge.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log q) group multiplications per exponentiation
 *   Space: O(1) beyond the group elements
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid row per protocol value, one column per symbol, value, and note.
 *   - Rows fill in as the protocol advances; a pending row is dim.
 *   - The two check rows turn green when the equations hold.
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

/** Modular inverse by the extended Euclidean algorithm. */
export function modInverse(value: number, modulus: number): number {
    let oldR = ((value % modulus) + modulus) % modulus;
    let r = modulus;
    let oldS = 1;
    let s = 0;
    while (r !== 0) {
        const quotient = Math.floor(oldR / r);
        const nextR = oldR - quotient * r;
        oldR = r;
        r = nextR;
        const nextS = oldS - quotient * s;
        oldS = s;
        s = nextS;
    }
    return ((oldS % modulus) + modulus) % modulus;
}

/** Deterministic challenge derived from every protocol value. */
export function challenge(values: number[], q: number): number {
    let hash = 0x811c9dc5;
    for (const value of values) {
        hash = Math.imul(hash ^ (value >>> 0), 0x01000193) >>> 0;
        hash = (hash ^ (hash >>> 15)) >>> 0;
    }
    return hash % q;
}

/** The prover's scalar answer, reduced into the group order. */
export function respond(k: number, c: number, x: number, q: number): number {
    return (((k + c * x) % q) + q) % q;
}

/** Recover a witness from two accepting transcripts with distinct challenges. */
export function extractWitness(s1: number, s2: number, c1: number, c2: number, q: number): number {
    const delta = (((c1 - c2) % q) + q) % q;
    return (((((s1 - s2) % q) + q) % q) * modInverse(delta, q)) % q;
}

export interface CpStatement {
    g: number;
    h: number;
    y1: number;
    y2: number;
    p: number;
    q: number;
}

export interface CpProof {
    t1: number;
    t2: number;
    c: number;
    s: number;
}

/** Check both verification equations of the proof. */
export function verify(statement: CpStatement, proof: CpProof): boolean {
    const { g, h, y1, y2, p } = statement;
    const left1 = modPow(g, proof.s, p);
    const right1 = (proof.t1 * modPow(y1, proof.c, p)) % p;
    const left2 = modPow(h, proof.s, p);
    const right2 = (proof.t2 * modPow(y2, proof.c, p)) % p;
    return left1 === right1 && left2 === right2;
}

const ROWS = ["g", "h", "y1", "y2", "k", "t1", "t2", "c", "s", "g^s", "t1*y1^c", "h^s", "t2*y2^c"];

function makeCells(
    values: Array<number | null>,
    final: boolean,
    accepted: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    values.forEach((value, row) => {
        const isCheck = row >= 9;
        const filled = value !== null;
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
            isCheck ? "verification" : "protocol",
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
    const task =
        (input as {
            x?: number;
            k?: number;
            p?: number;
            q?: number;
            g?: number;
            h?: number;
        } | null) ?? {};
    const p = typeof task.p === "number" && task.p > 4 ? Math.trunc(task.p) : 23;
    const q = typeof task.q === "number" && task.q > 1 ? Math.trunc(task.q) : 11;
    const g = typeof task.g === "number" ? ((task.g % p) + p) % p : 2;
    const h = typeof task.h === "number" ? ((task.h % p) + p) % p : modPow(g, 2, p);
    const x = typeof task.x === "number" ? ((Math.trunc(task.x) % q) + q) % q : 3;
    const k = typeof task.k === "number" ? ((Math.trunc(task.k) % q) + q) % q : 7;

    const y1 = modPow(g, x, p);
    const y2 = modPow(h, x, p);
    const t1 = modPow(g, k, p);
    const t2 = modPow(h, k, p);
    const c = challenge([g, h, y1, y2, t1, t2], q);
    const s = respond(k, c, x, q);
    const statement: CpStatement = { g, h, y1, y2, p, q };
    const proof: CpProof = { t1, t2, c, s };
    const accepted = verify(statement, proof);
    const left1 = modPow(g, s, p);
    const right1 = (t1 * modPow(y1, c, p)) % p;
    const left2 = modPow(h, s, p);
    const right2 = (t2 * modPow(y2, c, p)) % p;

    const values: Array<number | null> = [
        g,
        h,
        y1,
        y2,
        null,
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
            entities: makeCells(values, final, accepted),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                rows: ROWS.length,
                cols: 3,
                p,
                q,
                g,
                h,
                y1,
                y2,
                k,
                c,
                s,
                accepted,
                left1,
                right1,
                left2,
                right2,
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield push(
        0,
        `Public statement: y1 = ${y1} and y2 = ${y2} with generators g = ${g} and h = ${h} modulo ${p}.`,
        false,
        { phase: "statement", t1: -1, t2: -1 },
    );
    values[4] = k;
    yield push(1, `Prover samples the secret nonce k = ${k} modulo the group order ${q}.`, false, {
        phase: "nonce",
        t1: -1,
        t2: -1,
        x,
    });
    values[5] = t1;
    values[6] = t2;
    yield push(2, `Commit to t1 = g^k = ${t1} and t2 = h^k = ${t2}.`, false, {
        phase: "commit",
        t1,
        t2,
    });
    values[7] = c;
    yield push(3, `Challenge c = ${c} is derived from g, h, y1, y2, t1, t2.`, false, {
        phase: "challenge",
        t1,
        t2,
        c,
    });
    values[8] = s;
    yield push(4, `Respond with s = k + c x = ${k} + ${c} * ${x} = ${s} modulo ${q}.`, false, {
        phase: "respond",
        t1,
        t2,
        c,
        s,
    });
    values[9] = left1;
    values[10] = right1;
    values[11] = left2;
    values[12] = right2;
    yield push(
        5,
        accepted
            ? `Both equations hold: g^s = ${left1} = t1 y1^c and h^s = ${left2} = t2 y2^c.`
            : `Verification fails: ${left1} versus ${right1} and ${left2} versus ${right2}.`,
        false,
        {
            phase: "verify",
            t1,
            t2,
            c,
            s,
            left1,
            right1,
            left2,
            right2,
        },
    );
    yield push(
        6,
        accepted
            ? `Done: the verifier accepts that log_g y1 equals log_h y2.`
            : `Done: the verifier rejects the proof.`,
        true,
        { phase: "done", t1, t2, c, s },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Schnorr proof convinces the verifier that you know one discrete logarithm. Chaum-Pedersen does the same for two logarithms at once and, crucially, for the same secret. You commit to both exponentials with one nonce, receive one challenge, and answer with one scalar that is checked against both commitments. If the two public values had different logarithms, no single answer could satisfy both equations.",
        invariants: [
            "The statement is true exactly when log_g y1 equals log_h y2.",
            "The response is linear in the nonce and the challenge: s = k + c x.",
            "Both verification equations share the same s and c.",
            "Two accepting transcripts with different challenges determine x uniquely.",
        ],
        correctness:
            "Completeness is the algebra g^s = g^(k + c x) = t1 y1^c and the matching identity for h. For special soundness, suppose two accepting transcripts share t1 and t2 but have challenges c1 and c2 with responses s1 and s2. Subtracting the verification equations gives g^(s1 - s2) = y1^(c1 - c2) and the same for h, so x = (s1 - s2)/(c1 - c2) modulo q satisfies both y1 = g^x and y2 = h^x. Honest-verifier zero knowledge follows by simulating a transcript from a random challenge and response, setting t1 = g^s y1^(-c) and t2 = h^s y2^(-c), which has exactly the same distribution.",
        complexityRationale:
            "Each exponentiation uses square-and-multiply, O(log q) group multiplications, and the protocol needs a constant number of them. Only a constant number of group elements and scalars are stored, so the space is O(1).",
        uses: [
            "VRF proofs that a value was correctly derived from a public key",
            "Mixnets and verifiable shuffles that prove re-encryption consistency",
            "Anonymous credentials and verifiable encryption",
        ],
        references: [
            "Chaum and Pedersen, Wallet Databases with Observers, CRYPTO 1992",
            "Schnorr, Efficient Identification and Signatures for Smart Cards, CRYPTO 1989",
            "Camenisch and Stadler, Proof Systems for General Statements about Discrete Logarithms, 1997",
        ],
        workedExample:
            "Take p = 23, q = 11, g = 2, h = 4, and x = 3, so y1 = 8 and y2 = 18. With k = 7 the commitments are t1 = 13 and t2 = 8. If the challenge is c = 5 then s = 7 + 5 * 3 = 22 = 0 modulo 11. Verification checks g^s = 1 against t1 y1^c = 13 * 8^5 = 13 * 16 = 1 modulo 23, and h^s = 1 against t2 y2^c = 8 * 18^5 = 8 * 3 = 1 modulo 23. Both hold, and two transcripts with different challenges would extract x = 3.",
    },
    id: "chaum-pedersen-proof-of-equality",
    name: "Chaum-Pedersen Proof of Equal Logarithms",
    category: "cryptography-security",
    complexity: { time: "O(log q)", space: "O(1)" },
    defaultInput: { x: 3, k: 7, p: 23, q: 11, g: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the generators g, h and the public values y1, y2",
        "the prover picks a secret nonce k",
        "commit to t1 = g^k and t2 = h^k",
        "derive the challenge c from the commitment",
        "answer with s = k + c x modulo the group order",
        "verify g^s = t1 y1^c and h^s = t2 y2^c",
        "done: accept when both equations hold",
    ],
};

export default module;
