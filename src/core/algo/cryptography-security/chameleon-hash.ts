/**
 * chameleon-hash.ts - Chameleon Hash with a Discrete-Log Trapdoor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A chameleon hash behaves like an ordinary collision-resistant hash for
 * everyone, except the holder of a trapdoor can deliberately find a second
 * input with the same digest. With public parameters p, g and y = g^x mod p,
 * the digest of message m and nonce r is h = g^m * y^r mod p. Knowing x lets
 * one solve m' + x r' = m + x r (mod p - 1) for a new nonce r' that keeps h
 * unchanged. Without x, finding r' requires a discrete logarithm.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log p) modular multiplications per exponentiation
 *   Space: O(1) beyond the displayed values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the message, the nonce, the public key, and the digest.
 *   - The bar being recomputed is highlighted.
 *   - The final frame confirms the digest is unchanged by the collision.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Modular exponentiation by repeated squaring. */
function powMod(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = Math.max(0, Math.floor(exponent));
    while (e > 0) {
        if ((e & 1) === 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e >>>= 1;
    }
    return result;
}

/** Extended Euclidean algorithm for a modular inverse. */
function modInverse(value: number, modulus: number): number {
    let oldR = ((value % modulus) + modulus) % modulus;
    let r = modulus;
    let oldS = 1;
    let s = 0;
    while (r !== 0) {
        const q = Math.floor(oldR / r);
        [oldR, r] = [r, oldR - q * r];
        [oldS, s] = [s, oldS - q * s];
    }
    return ((oldS % modulus) + modulus) % modulus;
}

/** Greatest common divisor. */
function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) [x, y] = [y, x % y];
    return x;
}

/** Trial division primality test for the small demo modulus. */
function isPrime(n: number): boolean {
    if (n < 2) return false;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return false;
    return true;
}

/** Build the four value bars. */
function makeBars(
    message: number,
    nonce: number,
    publicKey: number,
    digest: number,
    active = -1,
): VisualEntity[] {
    const values = [
        { id: "message", label: `m=${message}`, value: message },
        { id: "nonce", label: `r=${nonce}`, value: nonce },
        { id: "public", label: `y=${publicKey}`, value: publicKey },
        { id: "digest", label: `h=${digest}`, value: digest },
    ];
    return values.map((item, index) => ({
        id: item.id,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: index === active ? "comparing" : "idle" as const,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The chameleon hash generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; g?: number; x?: number; message?: number; target?: number } | null) ?? {};
    const p = typeof task.p === "number" && isPrime(Math.floor(task.p)) && task.p >= 5 ? Math.floor(task.p) : 23;
    const g = typeof task.g === "number" && task.g > 1 && task.g < p ? Math.floor(task.g) : 2;
    let x = typeof task.x === "number" ? Math.floor(task.x) : 3;
    x = ((x % (p - 1)) + (p - 1)) % (p - 1);
    if (x === 0) x = 1;
    while (gcd(x, p - 1) !== 1) x += 1;
    const message = ((typeof task.message === "number" ? Math.floor(task.message) : 4) % (p - 1) + (p - 1)) % (p - 1);
    const target = ((typeof task.target === "number" ? Math.floor(task.target) : 9) % (p - 1) + (p - 1)) % (p - 1);

    const publicKey = powMod(g, x, p);
    const nonce = (message * 7 + 5) % (p - 1);
    const digest = (powMod(g, message, p) * powMod(publicKey, nonce, p)) % p;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(message, nonce, publicKey, digest),
        edges: [],
        description: `Trapdoor setup over the group modulo ${p} with generator ${g} and secret ${x}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { p, g, x, message, nonce, publicKey, digest, target },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(message, nonce, publicKey, digest, 2),
        edges: [],
        description: `Publish y = g^x mod p = ${publicKey}; the trapdoor x stays private.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { p, g, message, nonce, publicKey, digest, target },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(message, nonce, publicKey, digest, 1),
        edges: [],
        description: `Pick nonce r = ${nonce} for message m = ${message}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { p, g, message, nonce, publicKey, digest, target },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(message, nonce, publicKey, digest, 3),
        edges: [],
        description: `Digest h = g^m * y^r mod p = ${digest}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { p, g, message, nonce, publicKey, digest, target },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(message, nonce, publicKey, digest, 0),
        edges: [],
        description: `Wanted message m' = ${target}; keep the same digest h = ${digest}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { p, g, message, nonce, publicKey, digest, target },
    };
    step += 1;

    const inverse = modInverse(x, p - 1);
    const raw = ((message - target + x * nonce) % (p - 1) + (p - 1)) % (p - 1);
    const forgedNonce = (raw * inverse) % (p - 1);
    yield {
        stepNumber: step,
        entities: makeBars(target, forgedNonce, publicKey, digest, 1),
        edges: [],
        description: `Solve m' + x r' = m + x r mod ${p - 1} to get r' = ${forgedNonce}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { p, g, message, nonce: forgedNonce, publicKey, digest, target, inverse },
    };
    step += 1;

    const check = (powMod(g, target, p) * powMod(publicKey, forgedNonce, p)) % p;
    yield {
        stepNumber: step,
        entities: makeBars(target, forgedNonce, publicKey, check, 3),
        edges: [],
        description: `Verification recomputes ${check}, which ${check === digest ? "matches" : "differs from"} the original digest.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { p, g, message, nonce: forgedNonce, publicKey, digest, target, check, collided: check === digest },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(target, forgedNonce, publicKey, check),
        edges: [],
        description: `Done: (${target}, ${forgedNonce}) collides with (${message}, ${nonce}) under h = ${digest}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { p, g, message, nonce: forgedNonce, publicKey, digest, target, check, collided: check === digest },
    };
}

/** The chameleon hash module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A chameleon hash looks like a normal hash, but the person who built it keeps a secret key that lets them change the message while keeping the digest. The digest mixes the message and a random nonce, and the secret is an exponent. With the exponent you can solve a simple linear congruence for a new nonce; without it you would have to break a discrete logarithm.",
        invariants: [
            "The digest is always g^m times y^r modulo p.",
            "The public key satisfies y = g^x modulo p.",
            "A forged nonce r' satisfies m' + x r' = m + x r modulo p - 1, so the digest is preserved.",
        ],
        correctness:
            "Because g has order dividing p - 1, exponents are only meaningful modulo p - 1. The digest equals g raised to m + x r. Choosing r' congruent to (m - m' + x r) times x inverse modulo p - 1 makes m' + x r' congruent to m + x r, so the two digests are equal by construction. Anyone who does not know x cannot compute that quotient, and finding any colliding pair is as hard as solving a discrete logarithm in the group.",
        complexityRationale:
            "Each modular exponentiation uses repeated squaring and takes O(log p) multiplications, and the extended Euclidean algorithm for the inverse is also O(log p). Only a constant number of values is stored.",
        uses: [
            "Redactable and sanitizable signatures",
            "Accountable and updatable audit logs",
            "Blockchain designs that allow controlled history edits",
            "Commitments that can be equivocated by a designated party",
        ],
        references: [
            "Krawczyk and Rabin, Chameleon Hashing and Signatures, NDSS 2000",
            "Ateniese, Magri, de Medeiros, and Venturi, Redactable Signatures, 2005",
        ],
        workedExample:
            "Take p = 23, g = 2, x = 3, so y = 8. Hashing m = 4 with r = 11 gives h = 16 * 8^11 mod 23 = 16. For m' = 9 the congruence gives r' = 2, and 2^9 * 8^2 mod 23 is again 16.",
    },
    id: "chameleon-hash",
    name: "Chameleon Hash",
    category: "cryptography-security",
    complexity: { time: "O(log p)", space: "O(1)" },
    defaultInput: { p: 23, g: 2, x: 3, message: 4, target: 9 },
    visualType: "array",
    run,
    pseudocode: [
        "choose a prime p, a generator g, and a secret trapdoor x",
        "publish the modulus, the generator, and y = g^x mod p",
        "to hash a message m pick a nonce r",
        "compute h = g^m times y^r mod p",
        "to find a collision for a new message m' keep the same h",
        "solve m' + x r' = m + x r modulo p - 1 for r'",
        "verify g^m' times y^r' equals the original hash",
        "done: without x finding r' is as hard as discrete log",
    ],
};

export default module;
