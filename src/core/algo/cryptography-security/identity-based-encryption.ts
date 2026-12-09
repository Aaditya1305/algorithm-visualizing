/**
 * identity-based-encryption.ts - Toy Identity-Based Encryption
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * In identity-based encryption any string, such as an email address, doubles
 * as a public key. A trusted authority holds a master secret and issues each
 * user a private key derived from that identity, so a sender can encrypt
 * without fetching a certificate. This teaching model works in an additive
 * group modulo a small prime with the bilinear map e(a, b) = a * b, which
 * satisfies the same algebraic identity as a real cryptographic pairing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for this fixed-size toy instance
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row of cells shows the protocol values in the order they appear.
 *   - The active cell is yellow; already revealed cells are green.
 *   - The last cell confirms that the recovered message matches the input.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const P = 101;

/** Map an identity string to a nonzero scalar modulo P. */
function hashIdentity(text: string): number {
    let total = 0;
    for (let i = 0; i < text.length; i += 1) {
        total += text.charCodeAt(i);
    }
    return ((total % P) + P) % P || 1;
}

/** The toy bilinear map: multiplication modulo P is bilinear in each slot. */
function pair(a: number, b: number): number {
    return (a * b) % P;
}

const LABELS = ["s", "h", "d", "r", "U", "e(h,P)^r", "V", "e(d,U)", "m'", "ok"];

/** Build the protocol cells, revealing everything up to the given index. */
function makeCells(values: number[], revealed: number): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState =
            index > revealed ? "unvisited" : index === revealed ? "active" : "sorted";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: `${LABELS[index] ?? String(index)}=${value}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, index },
        };
    });
}

/** The identity-based encryption generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            identity?: string;
            message?: number;
            master?: number;
            randomness?: number;
        } | null) ?? {};
    const identity = typeof task.identity === "string" ? task.identity : "alice@example.com";
    const message = ((Math.floor(Number(task.message ?? 42)) % P) + P) % P;
    const master = ((Math.floor(Number(task.master ?? 7)) % P) + P) % P || 1;
    const randomness = ((Math.floor(Number(task.randomness ?? 5)) % P) + P) % P || 1;

    const h = hashIdentity(identity);
    const d = pair(master, h);
    const U = randomness;
    const shared = (pair(h, master) * randomness) % P;
    const V = (message + shared) % P;
    const decryptShared = pair(d, U);
    const recovered = ((V - decryptShared) % P + P) % P;
    const ok = recovered === message;

    const values = [master, h, d, randomness, U, shared, V, decryptShared, recovered, ok ? 1 : 0];
    const base = { p: P, identity, message };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values, 0),
        edges: [],
        description: `Authority picks master secret s = ${master} modulo ${P} and publishes P = s.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, master },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 1),
        edges: [],
        description: `Identity "${identity}" hashes to h = ${h}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, identityHash: h },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 2),
        edges: [],
        description: `Private key is d = s * h = ${master} * ${h} mod ${P} = ${d}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, identityHash: h, privateKey: d },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 3),
        edges: [],
        description: `Sender picks randomness r = ${randomness}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, randomness },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 4),
        edges: [],
        description: `Ephemeral value U = r = ${U}; it travels with the ciphertext.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, ephemeral: U },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 5),
        edges: [],
        description: `Shared value e(h, P)^r = (${h} * ${master} * ${randomness}) mod ${P} = ${shared}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, shared },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 6),
        edges: [],
        description: `Ciphertext V = m + shared = ${message} + ${shared} mod ${P} = ${V}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, ciphertext: V },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 7),
        edges: [],
        description: `Receiver recomputes e(d, U) = ${d} * ${U} mod ${P} = ${decryptShared}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, decryptShared },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 9),
        edges: [],
        description: `Recovered m' = V - e(d, U) = ${recovered}, which ${ok ? "matches" : "differs from"} the input.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base, recovered, ok, ciphertext: V, decryptShared },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a directory where your name is already the lock. Anyone can drop you a sealed message addressed to alice@example.com without first downloading a key. A central authority, which knows a master secret, gives Alice the matching physical key when she proves who she is. The mathematics makes the master secret and Alice's identity interact so that only her key can open what was sealed to her name.",
        invariants: [
            "The shared value computed by the sender equals the value computed by the receiver.",
            "A user's private key is the master secret times the hashed identity.",
            "The ciphertext hides the message by adding the shared value modulo the prime.",
        ],
        correctness:
            "The sender computes e(h, P) multiplied by r, which expands to h * s * r. The receiver computes e(d, U), which expands to (s * h) * r. Both are the same integer modulo P because multiplication is associative and commutative. Subtracting the receiver value from V therefore cancels the mask exactly and returns the message. In a real system the map is a cryptographic pairing and the mask is hashed, but the cancellation argument is identical.",
        complexityRationale:
            "Every quantity is a single scalar modulo a fixed prime, so each frame performs a constant number of multiplications. The time and space are therefore constant for this toy instance; real identity-based encryption costs a few pairings and scales with the security parameter.",
        uses: [
            "Certificate-free email and messaging encryption",
            "Short-lived keys derived from device or user identifiers",
            "Teaching the role of pairings in public-key protocols",
        ],
        references: [
            "Shamir, Identity-Based Cryptosystems and Signature Schemes, CRYPTO 1984",
            "Boneh and Franklin, Identity-Based Encryption from the Weil Pairing, CRYPTO 2001",
        ],
        workedExample:
            "With p = 101, s = 7, and identity alice@example.com hashing to h = 42, the private key is d = 7 * 42 mod 101 = 92. With r = 5 and message 42, the shared mask is 42 * 7 * 5 mod 101 = 56 and V becomes 98. The receiver computes 92 * 5 mod 101 = 56 and recovers 98 - 56 = 42.",
    },
    id: "identity-based-encryption",
    name: "Identity-Based Encryption",
    category: "cryptography-security",
    complexity: { time: "O(1) toy", space: "O(1)" },
    defaultInput: { identity: "alice@example.com", message: 42, master: 7, randomness: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a master secret s and publish P equal to s in the group",
        "hash the recipient identity to a scalar h",
        "derive the private key d as s times h",
        "encrypt by picking randomness r and setting U equal to r",
        "compute the shared value as the pairing of h and P raised to r",
        "hide the message by adding the shared value to get V",
        "decrypt by recomputing the pairing of d and U",
        "recover the message by subtracting that pairing from V",
        "done: confirm the recovered message matches the original",
    ],
};

export default module;
