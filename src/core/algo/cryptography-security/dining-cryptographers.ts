/**
 * dining-cryptographers.ts - The Dining Cryptographers Anonymity Protocol
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Several participants sit around a table. Each pair shares a secret bit, and
 * in a round each participant XORs the bits shared with everyone else. A
 * participant who wants to speak flips its own bit, and everyone announces the
 * result. Every pairwise secret is included twice, once by each member of the
 * pair, so all secrets cancel and the XOR of the announcements is the number of
 * speakers modulo two. When at most one participant speaks, the group learns
 * that someone spoke without learning who.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to build the pairwise secrets and O(n) per round
 *   Space: O(n^2) for the shared secret table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid rows are participants; the first n columns show shared secrets.
 *   - The final column shows each participant's announced bit.
 *   - The active row is highlighted as its bit is computed and announced.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface DiningInput {
    participants?: number;
    payers?: number[];
}

/** A deterministic, symmetric secret bit for an unordered pair. */
function pairBit(i: number, j: number): number {
    const lo = Math.min(i, j);
    const hi = Math.max(i, j);
    return (lo * 31 + hi * 17 + lo * hi * 5) & 1;
}

function makeCells(n: number, announced: Array<number | null>, focus: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c <= n; c += 1) {
            const isAnnounce = c === n;
            const bit = isAnnounce ? announced[r] : r === c ? null : pairBit(r, c);
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: bit === null || bit === undefined ? "-" : String(bit),
                value: bit === null || bit === undefined ? -1 : bit,
                state: r === focus ? "active" : bit === null || bit === undefined ? "unvisited" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, announce: isAnnounce, bit: bit ?? -1 },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DiningInput | null) ?? {};
    const n = Math.max(2, Math.min(8, Math.floor(Number(task.participants ?? 4)) || 4));
    const payers = Array.isArray(task.payers)
        ? [...new Set(task.payers.map((p) => Math.floor(Number(p))).filter((p) => p >= 0 && p < n))].sort((a, b) => a - b)
        : [2];
    const payerSet = new Set(payers);

    const announced: Array<number | null> = new Array(n).fill(null);
    const baseBits: number[] = new Array(n).fill(0);
    let step = 0;
    const frame = (focus: number, description: string, codeLineNumber: number, extra: Record<string, number | string | boolean | number[]> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(n, announced, focus),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: n,
            cols: n + 1,
            participants: n,
            baseBits: [...baseBits],
            announced: announced.map((bit) => (bit === null ? -1 : bit)),
            global: -1,
            payerCount: payerSet.size,
            someoneSpoke: false,
            ...extra,
        },
    });

    yield frame(-1, `${n} participants share one secret bit for each pair of seats.`, 0);
    yield frame(-1, "A round begins: each participant will combine the secrets it holds.", 1);

    for (let i = 0; i < n; i += 1) {
        let parity = 0;
        for (let j = 0; j < n; j += 1) {
            if (i !== j) parity ^= pairBit(i, j);
        }
        baseBits[i] = parity;
        yield frame(i, `Participant ${i} XORs the secrets shared with the other ${n - 1} seats and gets ${parity}.`, 2);
        const isPayer = payerSet.has(i);
        announced[i] = isPayer ? parity ^ 1 : parity;
        yield frame(i, isPayer ? `Participant ${i} wants to speak, so it flips its bit to ${announced[i]}.` : `Participant ${i} has nothing to say, so it keeps the bit ${announced[i]}.`, 3);
        yield frame(i, `Participant ${i} announces ${announced[i]} without revealing whether it flipped.`, 4);
    }

    const global = announced.reduce<number>((acc, bit) => acc ^ (bit ?? 0), 0);
    yield frame(-1, `XOR of all announcements is ${global}.`, 5);
    yield frame(-1, "Each pairwise secret was announced by both members of its pair, so every secret cancels.", 6);
    yield frame(-1, `The remaining parity ${global} equals the number of speakers modulo two.`, 7);
    const someoneSpoke = global === 1;
    yield frame(-1, someoneSpoke ? "Parity is one, so exactly one participant spoke, but no one can tell which." : "Parity is zero, so an even number of participants spoke, possibly none.", 8, {
        global,
        someoneSpoke,
    });
}

const module: AlgorithmModule = {
    id: "dining-cryptographers",
    name: "Dining Cryptographers",
    category: "cryptography-security",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { participants: 4, payers: [2] },
    visualType: "grid",
    run,
    pseudocode: [
        "n participants share one secret bit for each pair",
        "for the round, each participant starts with parity zero",
        "xor in the secret bit shared with every other participant",
        "a participant who wants to speak flips its own bit",
        "announce each participant's bit publicly",
        "xor all announced bits together",
        "every pairwise secret appears twice, so it cancels",
        "the result is the number of speakers modulo two",
        "done: someone spoke if the parity is one",
    ],
    education: {
        intuition:
            "Think of each shared secret as a coin known to exactly two people. If everyone announces the XOR of their coins, each coin is spoken twice and vanishes, leaving nothing. A person who wants to speak adds one extra flip, so the final XOR turns odd. The group learns that a speaker exists, but each announcement looks random on its own.",
        invariants: [
            "The secret table is symmetric: the bit shared by i and j equals the bit shared by j and i.",
            "Each participant's announced bit is the XOR of its pairwise secrets, optionally flipped once.",
            "The XOR of all announcements is the number of speakers modulo two.",
        ],
        correctness:
            "XOR is associative and each secret bit s(i,j) appears in exactly two announcements, those of i and j, so the total XOR contains s(i,j) twice and twice a bit is zero. What remains is one for each speaker who flipped. Hence the global parity equals the count of speakers modulo two. When at most one participant speaks, parity one proves that the speaker exists, and every individual announcement is uniformly distributed because it includes secrets unknown to the observers, so the identity stays hidden.",
        complexityRationale:
            "There are n(n-1)/2 pairs, each requiring one secret, so setup takes O(n^2) time and space. A round XORs n-1 secrets per participant, which is O(n) work each and O(n) per round.",
        uses: [
            "Anonymous message broadcast and metadata protection",
            "Teaching information-theoretic anonymity",
            "A building block for secure multi-party protocols",
        ],
        references: [
            "Chaum, The Dining Cryptographers Problem, 1988",
            "Schneider and Sidiropoulos, the DC-net family in anonymous communication surveys",
        ],
        workedExample:
            "With four participants and participant 2 speaking, suppose the pairwise bits give base parities [1, 0, 1, 0]. Participant 2 flips to 0, so the announcements are [1, 0, 0, 0] and their XOR is 1. Observers see only that the parity is odd, not that seat 2 was responsible.",
    },
};

export default module;
